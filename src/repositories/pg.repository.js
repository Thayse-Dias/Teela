/**
 * Repositório = o "tradutor" entre o Teela e as tabelas do banco.
 * O resto do sistema nunca escreve SQL: ele chama estas funções.
 *
 * Segurança: todos os valores entram por parâmetros ($1, $2…) e NUNCA colados dentro do texto SQL.
 * Isso impede "SQL injection" (alguém escrever comandos SQL dentro de uma mensagem).
 */

// Converte uma linha do banco (snake_case) para um objeto do nosso código (camelCase)
const paraChamado = (r) =>
  r && {
    id: Number(r.id),
    protocol: r.protocol,
    requesterPhone: r.requester_phone,
    category: r.category,
    priority: r.priority,
    priorityReason: r.priority_reason,
    status: r.status,
    location: r.location,
    equipment: r.equipment,
    description: r.description,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };

export function createRepository(pool) {
  const query = (texto, parametros) => pool.query(texto, parametros);

  return {
    /** O banco está respondendo? (usado pelo /health) */
    async ping() {
      await query('select 1');
      return true;
    },

    /**
     * Marca uma mensagem como "já vista".
     * Devolve true se é NOVA e false se já tinha sido processada (a Meta reenviou).
     */
    async claimMessage(waMessageId, phone) {
      const r = await query(
        'insert into processed_messages (wa_message_id, phone) values ($1, $2) on conflict do nothing returning wa_message_id',
        [waMessageId, phone],
      );
      return r.rowCount === 1;
    },

    /** Devolve a conversa em andamento da pessoa ou cria uma nova (se passou muito tempo parada). */
    async getOrCreateSession(phone, ttlMinutes = 120) {
      const aberta = await query(
        `update sessions set last_activity_at = now()
          where id = (select id from sessions
                       where phone = $1 and closed_at is null
                         and last_activity_at > now() - make_interval(mins => $2)
                       order by last_activity_at desc limit 1)
        returning id`,
        [phone, ttlMinutes],
      );
      if (aberta.rowCount > 0) return { id: aberta.rows[0].id };

      await query('update sessions set closed_at = now() where phone = $1 and closed_at is null', [phone]);
      const nova = await query('insert into sessions (phone) values ($1) returning id', [phone]);
      return { id: nova.rows[0].id };
    },

    async closeSession(sessionId) {
      await query('update sessions set closed_at = now() where id = $1', [sessionId]);
    },

    /** As últimas mensagens da conversa, da mais antiga para a mais nova. */
    async getHistory(sessionId, limit = 12) {
      const r = await query('select role, content from messages where session_id = $1 order by id desc limit $2', [sessionId, limit]);
      return r.rows.reverse();
    },

    async addMessage(sessionId, role, content) {
      await query('insert into messages (session_id, role, content) values ($1, $2, $3)', [sessionId, role, content]);
    },

    /**
     * O "rascunho" do chamado: os dados que o Teela entendeu e que aguardam o "sim" da pessoa.
     * Fica guardado na própria conversa (sessão) e some quando a conversa termina.
     */
    async getDraft(sessionId) {
      const r = await query('select draft from sessions where id = $1', [sessionId]);
      return r.rows[0]?.draft ?? null;
    },

    async saveDraft(sessionId, rascunho) {
      await query('update sessions set draft = $2::jsonb where id = $1', [sessionId, rascunho ? JSON.stringify(rascunho) : null]);
    },

    /** Grava o chamado. O protocolo é gerado pelo próprio banco. */
    async createTicket({ phone, categoria, prioridade, motivoPrioridade, local, equipamento, descricao }) {
      const r = await query(
        `insert into tickets (requester_phone, category, priority, priority_reason, location, equipment, description)
         values ($1, $2, $3, $4, $5, $6, $7) returning *`,
        [phone, categoria, prioridade, motivoPrioridade ?? null, local, equipamento, descricao],
      );
      return paraChamado(r.rows[0]);
    },

    /**
     * Busca um chamado pelo protocolo, mas SÓ se pertencer a esta pessoa.
     * O filtro por telefone está dentro da própria consulta: ninguém vê chamado de outro.
     */
    async getTicketForRequester(protocol, phone) {
      const r = await query('select * from tickets where protocol = $1 and requester_phone = $2', [protocol, phone]);
      return paraChamado(r.rows[0] ?? null);
    },

    /** Os últimos chamados da pessoa (do mais novo para o mais antigo). */
    async listTicketsByRequester(phone, limit = 3) {
      const r = await query('select * from tickets where requester_phone = $1 order by id desc limit $2', [phone, limit]);
      return r.rows.map(paraChamado);
    },
  };
}

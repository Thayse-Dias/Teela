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

const COLUNAS_ATUALIZAVEIS = {
  status: 'status',
  priority: 'priority',
  category: 'category',
  location: 'location',
  equipment: 'equipment',
  description: 'description',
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

    /** Busca um chamado por ID (uso interno do painel administrativo). */
    async getTicketById(id) {
      const r = await query('select * from tickets where id = $1', [id]);
      return paraChamado(r.rows[0] ?? null);
    },

    /** Lista chamados para o painel com filtros e paginação. */
    async listTickets({ status, priority, category, search, limit = 50, offset = 0 } = {}) {
      const condicoes = [];
      const parametros = [];
      const adicionar = (valor) => {
        parametros.push(valor);
        return `$${parametros.length}`;
      };

      if (status) condicoes.push(`status = ${adicionar(status)}`);
      if (priority) condicoes.push(`priority = ${adicionar(priority)}`);
      if (category) condicoes.push(`category = ${adicionar(category)}`);

      const termo = String(search ?? '').trim();
      if (termo) {
        const escapado = termo.replace(/[\\%_]/g, '\\$&');
        const p = adicionar(`%${escapado}%`);
        condicoes.push(
          `(protocol ilike ${p} escape '\\' or location ilike ${p} escape '\\' or equipment ilike ${p} escape '\\' or description ilike ${p} escape '\\')`,
        );
      }

      const where = condicoes.length > 0 ? `where ${condicoes.join(' and ')}` : '';
      const limiteSeguro = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 100);
      const offsetSeguro = Math.max(Number.parseInt(offset, 10) || 0, 0);

      const contagem = await query(`select count(*)::int as total from tickets ${where}`, [...parametros]);
      const total = contagem.rows[0]?.total ?? 0;

      const pLimit = `$${parametros.length + 1}`;
      const pOffset = `$${parametros.length + 2}`;

      const r = await query(
        `select * from tickets ${where}
          order by
            case when status in ('aberto', 'em_andamento', 'aguardando') then 0 else 1 end,
            case priority when 'critica' then 0 when 'alta' then 1 when 'media' then 2 else 3 end,
            id desc
          limit ${pLimit} offset ${pOffset}`,
        [...parametros, limiteSeguro, offsetSeguro],
      );

      return { items: r.rows.map(paraChamado), total, limit: limiteSeguro, offset: offsetSeguro };
    },

    /** Resumo numérico para os cards do dashboard. */
    async getTicketSummary() {
      const r = await query(`
        select
          count(*)::int as total,
          count(*) filter (where status = 'aberto')::int as aberto,
          count(*) filter (where status = 'em_andamento')::int as em_andamento,
          count(*) filter (where status = 'aguardando')::int as aguardando,
          count(*) filter (where status = 'concluido')::int as concluido,
          count(*) filter (where status = 'cancelado')::int as cancelado,
          count(*) filter (where priority = 'critica' and status not in ('concluido', 'cancelado'))::int as criticos_abertos,
          count(*) filter (where priority = 'alta' and status not in ('concluido', 'cancelado'))::int as altas_abertas
        from tickets
      `);
      const row = r.rows[0] ?? {};
      return {
        total: row.total ?? 0,
        byStatus: {
          aberto: row.aberto ?? 0,
          em_andamento: row.em_andamento ?? 0,
          aguardando: row.aguardando ?? 0,
          concluido: row.concluido ?? 0,
          cancelado: row.cancelado ?? 0,
        },
        criticosAbertos: row.criticos_abertos ?? 0,
        altasAbertas: row.altas_abertas ?? 0,
      };
    },

    /** Atualiza campos permitidos de um chamado (uso do painel por operador/admin). */
    async updateTicket(id, campos = {}) {
      const sets = [];
      const parametros = [id];

      for (const [chave, coluna] of Object.entries(COLUNAS_ATUALIZAVEIS)) {
        if (campos[chave] !== undefined) {
          parametros.push(campos[chave]);
          sets.push(`${coluna} = $${parametros.length}`);
        }
      }

      if (sets.length === 0) return this.getTicketById(id);

      sets.push('updated_at = now()');
      const r = await query(`update tickets set ${sets.join(', ')} where id = $1 returning *`, parametros);
      return paraChamado(r.rows[0] ?? null);
    },
  };
}
/**
 * Repositório em memória: finge ser o banco, com tudo o que as ferramentas e a conversa usam.
 * `estado.falhar` permite simular o banco falhando em uma operação específica.
 */
export function criarRepoEmMemoria({ falharAoGravar = false } = {}) {
  const estado = {
    chamados: [],
    sessoes: [],
    mensagens: [],
    vistas: new Set(),
    falhar: new Set(falharAoGravar ? ['createTicket'] : []),
  };
  const checar = (operacao) => {
    if (estado.falhar.has(operacao)) throw new Error(`falha simulada em ${operacao}`);
  };

  return {
    chamados: estado.chamados, // atalho usado pelos testes antigos
    estado,

    async claimMessage(idMensagem) {
      checar('claimMessage');
      if (estado.vistas.has(idMensagem)) return false;
      estado.vistas.add(idMensagem);
      return true;
    },

    async getOrCreateSession(phone) {
      checar('getOrCreateSession');
      let sessao = estado.sessoes.find((s) => s.phone === phone && !s.encerrada);
      if (!sessao) {
        sessao = { id: `sessao-${estado.sessoes.length + 1}`, phone, encerrada: false };
        estado.sessoes.push(sessao);
      }
      return { id: sessao.id };
    },
    async getDraft(idSessao) {
      return estado.sessoes.find((x) => x.id === idSessao)?.rascunho ?? null;
    },
    async saveDraft(idSessao, rascunho) {
      checar('saveDraft');
      const sessao = estado.sessoes.find((x) => x.id === idSessao);
      if (sessao) sessao.rascunho = rascunho;
    },
    async closeSession(id) {
      const sessao = estado.sessoes.find((s) => s.id === id);
      if (sessao) sessao.encerrada = true;
    },
    async getHistory(idSessao, limite = 12) {
      return estado.mensagens.filter((m) => m.idSessao === idSessao).slice(-limite).map(({ role, content }) => ({ role, content }));
    },
    async addMessage(idSessao, role, content) {
      estado.mensagens.push({ idSessao, role, content });
    },

    async createTicket({ phone, categoria, prioridade, motivoPrioridade, local, equipamento, descricao }) {
      checar('createTicket');
      const numero = estado.chamados.length + 1;
      const agora = new Date('2026-12-03T10:00:00Z');
      const chamado = {
        id: numero,
        protocol: `MNT-2026-${String(numero).padStart(6, '0')}`,
        requesterPhone: phone,
        category: categoria,
        priority: prioridade,
        priorityReason: motivoPrioridade,
        status: 'aberto',
        location: local,
        equipment: equipamento,
        description: descricao,
        createdAt: agora,
        updatedAt: agora,
      };
      estado.chamados.push(chamado);
      return chamado;
    },
    async getTicketForRequester(protocolo, phone) {
      return estado.chamados.find((c) => c.protocol === protocolo && c.requesterPhone === phone) ?? null;
    },
    async listTicketsByRequester(phone, limite = 3) {
      return estado.chamados.filter((c) => c.requesterPhone === phone).slice(-limite).reverse();
    },
  };
}

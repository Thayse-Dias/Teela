import { describe, it, expect } from 'vitest';
import {
  suggestPriority, validateTicketInput, extractProtocol, formatConfirmation, ticketForAi,
} from '../../src/services/ticket.service.js';

describe('suggestPriority: a prioridade vem das regras da empresa', () => {
  it('usa a prioridade-base da categoria', () => {
    expect(suggestPriority({ categoria: 'Climatização', descricao: 'não gela' }).prioridade).toBe('media');
    expect(suggestPriority({ categoria: 'Equipamentos', descricao: 'ruído estranho' }).prioridade).toBe('alta');
  });
  it('vazamento ativo eleva para alta', () => {
    expect(suggestPriority({ categoria: 'Hidráulica', descricao: 'vazamento na torneira' }).prioridade).toBe('alta');
  });
  it('demandas estéticas ficam em baixa', () => {
    expect(suggestPriority({ categoria: 'Elétrica', descricao: 'lâmpada queimada' }).prioridade).toBe('baixa');
    expect(suggestPriority({ categoria: 'Civil', descricao: 'pintura riscada' }).prioridade).toBe('baixa');
  });
  it('quando há sinais de alta e de baixa, "alta" vence', () => {
    expect(suggestPriority({ categoria: 'Civil', descricao: 'pintura descascando por infiltração' }).prioridade).toBe('alta');
  });
});

describe('suggestPriority: regras personalizadas da empresa', () => {
  it.each([
    ['A porta da sala 3 não abre', 'Outros'],
    ['a janela do auditório está quebrada', 'Civil'],
    ['O ar-condicionado da recepção não liga', 'Climatização'],
    ['ar condicionado pingando em cima da mesa', 'Climatização'],
    ['tem goteira no teto da copa', 'Civil'],
    ['o forro PVC do corredor caiu', 'Civil'],
    ['a fechadura da sala 2 está quebrada', 'Outros'],
    ['o teto da sala caiu um pedaço', 'Civil'],
  ])('"%s" -> alta', (descricao, categoria) => {
    expect(suggestPriority({ categoria, descricao }).prioridade).toBe('alta');
  });

  it('um pedido comum sem palavras de alerta mantém a prioridade-base', () => {
    expect(suggestPriority({ categoria: 'Climatização', descricao: 'o controle remoto sumiu' }).prioridade).toBe('media');
  });
});

describe('validateTicketInput: os três dados são obrigatórios', () => {
  it('aponta o que falta', () => {
    const r = validateTicketInput({ categoria: 'Civil', local: '', equipamento: 'parede', descricao: 'rachadura' });
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual(['local']);
  });
  it('trata "não informado" e "N/A" como ausentes (a IA não pode preencher por suposição)', () => {
    const r = validateTicketInput({ categoria: 'Civil', local: 'não informado', equipamento: 'N/A', descricao: 'rachadura' });
    expect(r.missing).toEqual(['local', 'equipamento']);
  });
  it('categoria inventada vira "Outros"', () => {
    const r = validateTicketInput({ categoria: 'Magia', local: 'sala 1', equipamento: 'x1', descricao: 'abc' });
    expect(r.ok).toBe(true);
    expect(r.value.categoria).toBe('Outros');
  });
});

describe('extractProtocol', () => {
  it('acha o protocolo em qualquer caixa', () => {
    expect(extractProtocol('meu chamado mnt-2026-000012 como está?')).toBe('MNT-2026-000012');
  });
  it('devolve null quando não há protocolo', () => {
    expect(extractProtocol('sem protocolo')).toBeNull();
    expect(extractProtocol(null)).toBeNull();
  });
});

const chamado = {
  protocol: 'MNT-2026-000012', category: 'Climatização', location: 'Sala de reuniões', equipment: 'Ar-condicionado',
  description: 'Não gela', priority: 'media', status: 'aberto', requesterPhone: '5582999990000',
  createdAt: new Date('2026-12-03T10:00:00Z'), updatedAt: new Date('2026-12-03T10:00:00Z'),
};

describe('formatConfirmation', () => {
  it('traz protocolo e resumo do chamado', () => {
    const texto = formatConfirmation(chamado);
    expect(texto).toContain('MNT-2026-000012');
    expect(texto).toContain('Sala de reuniões');
    expect(texto).toContain('Média');
  });
});

describe('ticketForAi', () => {
  it('nunca inclui o telefone do solicitante', () => {
    const dados = ticketForAi(chamado);
    expect(JSON.stringify(dados)).not.toContain('5582999990000');
    expect(dados.situacao).toBe('Aberto');
  });
});
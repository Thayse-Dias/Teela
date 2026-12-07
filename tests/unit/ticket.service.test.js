import { describe, it, expect } from 'vitest';
import {
  suggestPriority, validateTicketInput, extractProtocol, formatConfirmation, formatDraftPrompt, registrarChamado, ticketForAi,
} from '../../src/services/ticket.service.js';
import { criarRepoEmMemoria } from '../helpers/fake-repo.js';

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
    expect(extractProtocol('meu chamado mnt-2026-1247 como está?')).toBe('MNT-2026-1247');
  });
  it('aceita protocolos de 4 dígitos (novo formato) e de 6 dígitos (antigo)', () => {
    expect(extractProtocol('MNT-2026-0001')).toBe('MNT-2026-0001');
    expect(extractProtocol('MNT-2026-000012')).toBe('MNT-2026-000012');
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

describe('formatConfirmation: a mensagem final da imagem', () => {
  it('é curta: sucesso + protocolo, sem categoria, descrição nem prioridade', () => {
    const texto = formatConfirmation(chamado);
    expect(texto).toContain('Seu chamado foi registrado com sucesso!');
    expect(texto).toContain('Protocolo: *MNT-2026-000012*');
    expect(texto).not.toMatch(/Prioridade|Categoria|Descrição/);
  });
});

describe('formatDraftPrompt: a pergunta "Está correto?" da imagem', () => {
  const texto = formatDraftPrompt({ local: 'Quarto 305', equipamento: 'Ar-condicionado', descricao: 'não gela' });
  it('mostra local e equipamento e pergunta se está correto', () => {
    expect(texto).toContain('Entendi! Vou abrir um chamado de manutenção.');
    expect(texto).toContain('Preciso apenas confirmar:');
    expect(texto).toContain('📍 Local: Quarto 305');
    expect(texto).toContain('⚙️ Equipamento: Ar-condicionado');
    expect(texto).toContain('Está correto?');
  });
  it('não menciona protocolo (nada foi registrado ainda)', () => {
    expect(texto).not.toMatch(/MNT-|Protocolo/);
  });
});

describe('registrarChamado: o único caminho que grava um chamado de conversa', () => {
  const dados = { categoria: 'Climatização', local: 'Quarto 305', equipamento: 'Ar-condicionado', descricao: 'não gela' };

  it('valida, calcula a prioridade pelas regras e grava', async () => {
    const repo = criarRepoEmMemoria();
    const r = await registrarChamado({ repo, phone: '5582911110001', dados });
    expect(r.ok).toBe(true);
    expect(r.chamado).toMatchObject({ category: 'Climatização', location: 'Quarto 305', priority: 'media', requesterPhone: '5582911110001' });
  });

  it('com dados faltando, não grava nada', async () => {
    const repo = criarRepoEmMemoria();
    const r = await registrarChamado({ repo, phone: '55', dados: { ...dados, local: '' } });
    expect(r).toEqual({ ok: false, missing: ['local'] });
    expect(repo.chamados).toHaveLength(0);
  });

  it('se o banco falhar, o erro sobe (quem chamou decide o que dizer)', async () => {
    const repo = criarRepoEmMemoria({ falharAoGravar: true });
    await expect(registrarChamado({ repo, phone: '55', dados })).rejects.toThrow();
  });
});

describe('ticketForAi', () => {
  it('nunca inclui o telefone do solicitante', () => {
    const dados = ticketForAi(chamado);
    expect(JSON.stringify(dados)).not.toContain('5582999990000');
    expect(dados.situacao).toBe('Aberto');
  });
});

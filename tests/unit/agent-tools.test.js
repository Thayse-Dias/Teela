import { describe, it, expect } from 'vitest';
import { createToolExecutor, createTurnState, TOOL_DEFINITIONS } from '../../src/services/agent-tools.js';
import { criarRepoEmMemoria } from '../helpers/fake-repo.js';
import { loggerSilencioso } from '../helpers/test-env.js';

const ANA = '5582911110001';
const BRUNO = '5582911110002';
const completo = { categoria: 'Climatização', local: 'Sala de reuniões', equipamento: 'Ar-condicionado', descricao: 'Não liga' };

function preparar(opcoes) {
  const repo = criarRepoEmMemoria(opcoes);
  const executor = createToolExecutor({ repo, logger: loggerSilencioso });
  return { repo, executor, turn: createTurnState() };
}

describe('TOOL_DEFINITIONS', () => {
  it('a IA só tem duas ferramentas: abrir e consultar chamado', () => {
    expect(TOOL_DEFINITIONS.map((t) => t.name)).toEqual(['abrir_chamado', 'consultar_chamado']);
  });
});

describe('abrir_chamado', () => {
  it('com todos os dados: grava, devolve o protocolo e a prioridade vem das regras', async () => {
    const { executor, repo, turn } = preparar();
    const r = await executor.execute('abrir_chamado', { ...completo, descricao: 'Ar-condicionado não liga' }, { phone: ANA, turn });
    expect(r).toMatchObject({ ok: true, protocolo: 'MNT-2026-000001', prioridade_sugerida: 'alta' }); // regra: ar condicionado + não liga
    expect(repo.chamados).toHaveLength(1);
    expect(turn.chamadosCriados).toBe(1);
    expect(turn.protocolosConhecidos.has('MNT-2026-000001')).toBe(true);
  });

  it('faltando dados: NÃO grava e diz à IA o que perguntar', async () => {
    const { executor, repo, turn } = preparar();
    const r = await executor.execute('abrir_chamado', { ...completo, local: '' }, { phone: ANA, turn });
    expect(r).toMatchObject({ ok: false, erro: 'campos_faltando', faltando: ['local'] });
    expect(repo.chamados).toHaveLength(0);
  });

  it('"não informado" não vale como dado (a IA não pode preencher por suposição)', async () => {
    const { executor, repo, turn } = preparar();
    const r = await executor.execute('abrir_chamado', { ...completo, equipamento: 'não informado' }, { phone: ANA, turn });
    expect(r.ok).toBe(false);
    expect(repo.chamados).toHaveLength(0);
  });

  it('usa o telefone de quem escreveu, mesmo que a IA tente informar outro', async () => {
    const { executor, repo, turn } = preparar();
    await executor.execute('abrir_chamado', { ...completo, telefone: BRUNO, phone: BRUNO }, { phone: ANA, turn });
    expect(repo.chamados[0].requesterPhone).toBe(ANA);
  });

  it('se o banco falhar: avisa a IA para NÃO dizer que registrou e marca a falha', async () => {
    const { executor, turn } = preparar({ falharAoGravar: true });
    const r = await executor.execute('abrir_chamado', completo, { phone: ANA, turn });
    expect(r).toMatchObject({ ok: false, erro: 'falha_persistencia' });
    expect(r.instrucao).toMatch(/NÃO diga/);
    expect(turn.falhaPersistencia).toBe(true);
    expect(turn.chamadosCriados).toBe(0);
  });

  it('o mesmo pedido repetido na mesma rodada não duplica o chamado', async () => {
    const { executor, repo, turn } = preparar();
    await executor.execute('abrir_chamado', completo, { phone: ANA, turn });
    const r = await executor.execute('abrir_chamado', completo, { phone: ANA, turn });
    expect(r).toMatchObject({ ok: true, ja_existia: true });
    expect(repo.chamados).toHaveLength(1);
  });

  it('categoria fora da lista vira "Outros" (a IA não inventa categorias)', async () => {
    const { executor, repo, turn } = preparar();
    await executor.execute('abrir_chamado', { ...completo, categoria: 'Magia' }, { phone: ANA, turn });
    expect(repo.chamados[0].category).toBe('Outros');
  });
});

describe('abrir_chamado com confirmação (fluxo da imagem)', () => {
  function prepararComConfirmacao() {
    const repo = criarRepoEmMemoria();
    const executor = createToolExecutor({ repo, logger: loggerSilencioso, confirmarAntes: true });
    return { repo, executor, turn: createTurnState() };
  }

  it('NÃO grava: guarda um rascunho e avisa a IA que ainda não foi registrado', async () => {
    const { executor, repo, turn } = prepararComConfirmacao();
    const r = await executor.execute('abrir_chamado', completo, { phone: ANA, turn });
    expect(r).toMatchObject({ ok: true, aguardando_confirmacao: true });
    expect(r.instrucao).toMatch(/AINDA NÃO/);
    expect(r).not.toHaveProperty('protocolo');
    expect(repo.chamados).toHaveLength(0);
    expect(turn.chamadosCriados).toBe(0);
    expect(turn.rascunho).toMatchObject({ local: 'Sala de reuniões', equipamento: 'Ar-condicionado' });
  });

  it('faltando dados, continua perguntando (nem rascunho existe)', async () => {
    const { executor, turn } = prepararComConfirmacao();
    const r = await executor.execute('abrir_chamado', { ...completo, local: '' }, { phone: ANA, turn });
    expect(r).toMatchObject({ ok: false, erro: 'campos_faltando' });
    expect(turn.rascunho).toBeNull();
  });
});

describe('consultar_chamado', () => {
  async function comChamadoDaAna() {
    const ctx = preparar();
    await ctx.executor.execute('abrir_chamado', completo, { phone: ANA, turn: createTurnState() });
    return ctx;
  }

  it('a pessoa consulta o próprio chamado pelo protocolo', async () => {
    const { executor, turn } = await comChamadoDaAna();
    const r = await executor.execute('consultar_chamado', { protocolo: 'mnt-2026-000001' }, { phone: ANA, turn });
    expect(r.encontrado).toBe(true);
    expect(r.chamados[0]).toMatchObject({ protocolo: 'MNT-2026-000001', situacao: 'Aberto' });
    expect(turn.consultouChamado).toBe(true);
  });

  it('sem protocolo: lista os últimos chamados da própria pessoa', async () => {
    const { executor, turn } = await comChamadoDaAna();
    const r = await executor.execute('consultar_chamado', { protocolo: null }, { phone: ANA, turn });
    expect(r.chamados).toHaveLength(1);
  });

  it('ISOLAMENTO: outra pessoa não vê o chamado, e a resposta é igual a "não existe"', async () => {
    const { executor } = await comChamadoDaAna();
    const doBruno = await executor.execute('consultar_chamado', { protocolo: 'MNT-2026-000001' }, { phone: BRUNO, turn: createTurnState() });
    const inexistente = await executor.execute('consultar_chamado', { protocolo: 'MNT-2026-000999' }, { phone: BRUNO, turn: createTurnState() });
    expect(doBruno.encontrado).toBe(false);
    expect(doBruno).toEqual(inexistente);
    expect(JSON.stringify(doBruno)).not.toMatch(/Sala de reuniões|Climatização/);
  });

  it('o telefone nunca é entregue à IA', async () => {
    const { executor, turn } = await comChamadoDaAna();
    const r = await executor.execute('consultar_chamado', { protocolo: null }, { phone: ANA, turn });
    expect(JSON.stringify(r)).not.toContain(ANA);
  });

  it('protocolo em formato errado recebe uma orientação, não uma lista', async () => {
    const { executor, turn } = await comChamadoDaAna();
    const r = await executor.execute('consultar_chamado', { protocolo: 'abc123' }, { phone: ANA, turn });
    expect(r.encontrado).toBe(false);
    expect(r.observacao).toMatch(/MNT-AAAA-NNNN/);
  });
});

describe('execute', () => {
  it('ferramenta desconhecida não derruba o sistema', async () => {
    const { executor, turn } = preparar();
    expect(await executor.execute('apagar_tudo', {}, { phone: ANA, turn })).toEqual({ ok: false, erro: 'ferramenta_desconhecida' });
  });

  it('erro inesperado dentro da ferramenta vira uma resposta de falha', async () => {
    const repoQuebrado = { listTicketsByRequester: async () => { throw new Error('boom'); } };
    const executor = createToolExecutor({ repo: repoQuebrado, logger: loggerSilencioso });
    const r = await executor.execute('consultar_chamado', { protocolo: null }, { phone: ANA, turn: createTurnState() });
    expect(r).toEqual({ ok: false, erro: 'falha_interna' });
  });
});

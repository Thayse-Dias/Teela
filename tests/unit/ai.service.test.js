import { describe, it, expect } from 'vitest';
import { createAiService, buildInstructions } from '../../src/services/ai.service.js';
import { createToolExecutor } from '../../src/services/agent-tools.js';
import { criarEnvDeTeste, loggerSilencioso } from '../helpers/test-env.js';
import { criarOpenAIFalsa, dizer, pedirFerramenta } from '../helpers/fake-openai.js';
import { criarRepoEmMemoria } from '../helpers/fake-repo.js';

const ANA = '5582911110001';
const completo = { categoria: 'Hidráulica', local: 'Banheiro 2', equipamento: 'Torneira', descricao: 'Vazamento constante' };

function montar(roteiro, opcoesRepo) {
  const repo = criarRepoEmMemoria(opcoesRepo);
  const client = criarOpenAIFalsa(roteiro);
  const executor = createToolExecutor({ repo, logger: loggerSilencioso });
  const ai = createAiService({ client, env: criarEnvDeTeste(), executor, logger: loggerSilencioso });
  return { ai, client, repo };
}

describe('buildInstructions: as regras que a IA recebe', () => {
  const texto = buildInstructions();
  it('proíbe inventar dados e protocolos', () => {
    expect(texto).toMatch(/NUNCA invente/);
    expect(texto).toMatch(/NUNCA escreva nem invente números de protocolo/);
  });
  it('pede agilidade: abrir o chamado assim que tiver os dados', () => {
    expect(texto).toMatch(/IMEDIATAMENTE/);
  });
  it('orienta bombeiros e SAMU em caso de risco', () => {
    expect(texto).toMatch(/193/);
    expect(texto).toMatch(/192/);
  });
  it('diz que a IA não decide prioridade e não conhece procedimentos', () => {
    expect(texto).toMatch(/NÃO define prioridade/);
    expect(texto).toMatch(/não tem essa informação/);
  });
  it('lista as categorias oficiais', () => {
    expect(texto).toContain('Elétrica, Hidráulica, Climatização, Civil, Equipamentos, Outros');
  });
});

describe('respond: conversa com a IA', () => {
  it('só texto: devolve a resposta e nenhum chamado é criado (faltam dados)', async () => {
    const { ai, repo } = montar([dizer('Qual é o local exato e qual equipamento está com defeito?')]);
    const r = await ai.respond({ phone: ANA, history: [], userText: 'o ar condicionado está com defeito' });
    expect(r.text).toMatch(/local exato/);
    expect(r.turn.chamadosCriados).toBe(0);
    expect(repo.chamados).toHaveLength(0);
  });

  it('a IA pede a ferramenta, o sistema grava, e a IA recebe o resultado para concluir', async () => {
    const { ai, client, repo } = montar([pedirFerramenta('abrir_chamado', completo), dizer('Pronto!')]);
    const r = await ai.respond({ phone: ANA, history: [], userText: 'torneira vazando no banheiro 2' });

    expect(repo.chamados).toHaveLength(1);
    expect(repo.chamados[0]).toMatchObject({ requesterPhone: ANA, priority: 'alta' });
    expect(r.turn.chamadosCriados).toBe(1);

    expect(client.requests).toHaveLength(2);
    const ultimo = client.requests[1].messages.at(-1);
    expect(ultimo.role).toBe('tool');
    expect(ultimo.tool_call_id).toBeTruthy();
    expect(JSON.parse(ultimo.content)).toMatchObject({ ok: true, protocolo: 'MNT-2026-000001' });
  });

  it('envia as regras, as duas ferramentas e o modelo configurado', async () => {
    const { ai, client } = montar([dizer('oi')]);
    await ai.respond({ phone: ANA, history: [], userText: 'oi' });
    const req = client.requests[0];
    expect(req.messages[0].role).toBe('system');
    expect(req.messages[0].content).toMatch(/Teela/);
    expect(req.tools.map((t) => t.function.name)).toEqual(['abrir_chamado', 'consultar_chamado']);
    expect(req.model).toBe('gpt-4o-mini');
  });

  it('inclui o histórico: a IA lembra do que já foi dito', async () => {
    const { ai, client } = montar([dizer('Obrigada!')]);
    const history = [
      { role: 'user', content: 'ar quebrado' },
      { role: 'assistant', content: 'Qual o local?' },
    ];
    await ai.respond({ phone: ANA, history, userText: 'sala 3' });
    expect(client.requests[0].messages.slice(1).map((i) => i.content)).toEqual(['ar quebrado', 'Qual o local?', 'sala 3']);
  });

  it('se a IA mandar argumentos quebrados, o sistema não cai e trata como dados faltando', async () => {
    const quebrado = {
      choices: [{
        message: {
          role: 'assistant',
          content: null,
          tool_calls: [{ id: 'c1', type: 'function', function: { name: 'abrir_chamado', arguments: '{isso não é json' } }],
        },
      }],
    };
    const { ai, repo } = montar([quebrado, dizer('Pode me dar mais detalhes?')]);
    const r = await ai.respond({ phone: ANA, history: [], userText: 'oi' });
    expect(repo.chamados).toHaveLength(0);
    expect(r.text).toMatch(/detalhes/);
  });

  it('se o banco falhar ao gravar, a rodada registra a falha (nenhum protocolo existe)', async () => {
    const { ai } = montar([pedirFerramenta('abrir_chamado', completo), dizer('Registrei seu chamado!')], { falharAoGravar: true });
    const r = await ai.respond({ phone: ANA, history: [], userText: 'torneira vazando' });
    expect(r.turn.falhaPersistencia).toBe(true);
    expect(r.turn.chamadosCriados).toBe(0);
  });

  it('limite de passos: se a IA ficar pedindo ferramentas sem parar, o sistema interrompe', async () => {
    const insistente = Array.from({ length: 8 }, (_, i) => pedirFerramenta('consultar_chamado', { protocolo: null }, `c${i}`));
    const { ai, client } = montar(insistente);
    const r = await ai.respond({ phone: ANA, history: [], userText: 'status' });
    expect(r.excedeu).toBe(true);
    expect(client.requests).toHaveLength(5);
  });

  it('se a OpenAI estiver fora do ar, o erro sobe para quem chamou tratar (a conversa mostra uma mensagem educada)', async () => {
    const { ai } = montar([new Error('503 Service Unavailable')]);
    await expect(ai.respond({ phone: ANA, history: [], userText: 'oi' })).rejects.toThrow(/503/);
  });

  it('resposta da OpenAI sem "output" nem texto: devolve texto vazio, sem quebrar', async () => {
    const { ai } = montar([{}]);
    const r = await ai.respond({ phone: ANA, history: [], userText: 'oi' });
    expect(r).toMatchObject({ text: '', excedeu: false });
    expect(r.turn.chamadosCriados).toBe(0);
  });

  it('pedido de ferramenta com argumentos vazios é tratado como "sem dados" (não grava nada)', async () => {
    const semArgumentos = {
      choices: [{
        message: {
          role: 'assistant',
          content: null,
          tool_calls: [{ id: 'c1', type: 'function', function: { name: 'abrir_chamado', arguments: '' } }],
        },
      }],
    };
    const { ai, repo, client } = montar([semArgumentos, dizer('Qual é o local?')]);
    const r = await ai.respond({ phone: ANA, history: [], userText: 'ar quebrado' });
    expect(repo.chamados).toHaveLength(0);
    const ultimo = client.requests[1].messages.at(-1);
    expect(ultimo.role).toBe('tool');
    expect(ultimo.tool_call_id).toBe('c1');
    expect(JSON.parse(ultimo.content)).toMatchObject({ ok: false, erro: 'campos_faltando' });
    expect(r.text).toMatch(/local/i);
  });
});
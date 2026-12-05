import { describe, it, expect } from 'vitest';
import { createConversationService } from '../../src/services/conversation.service.js';
import { createAiService } from '../../src/services/ai.service.js';
import { createToolExecutor } from '../../src/services/agent-tools.js';
import { createMessageIntake } from '../../src/services/message-intake.js';
import { createRateLimiter } from '../../src/utils/rate-limiter.js';
import { createLogger } from '../../src/utils/logger.js';
import { criarEnvDeTeste } from '../helpers/test-env.js';
import { criarOpenAIFalsa, dizer, pedirFerramenta } from '../helpers/fake-openai.js';
import { criarRepoEmMemoria } from '../helpers/fake-repo.js';
import { criarWhatsAppFalso } from '../helpers/fake-whatsapp.js';

const ANA = '5582911110001';
const BRUNO = '5582911110002';
const EQUIPE = '5582988887777';
const arCompleto = { categoria: 'Climatização', local: 'Sala de reuniões, 2º andar', equipamento: 'Ar-condicionado', descricao: 'Não está refrigerando' };

let contador = 0;
const msg = (from, text, id) => ({ id: id ?? `wamid.T${++contador}`, from, text, type: 'text', processable: true });
const ultima = (sistema, para) => sistema.whatsapp.enviadas.filter((e) => e.para === para).at(-1)?.texto;

/** Monta a conversa inteira com peças falsas (IA, WhatsApp) e um banco em memória. */
function montar({ roteiro = [], opcoesRepo, whatsapp = criarWhatsAppFalso(), limite = { max: 1000, windowSeconds: 60 }, env = criarEnvDeTeste({ HUMAN_CONTACT_NUMBER: EQUIPE }) } = {}) {
  const logs = [];
  const logger = createLogger({ level: 'debug', destination: { write: (l) => logs.push(l) } });
  const repo = criarRepoEmMemoria(opcoesRepo);
  const client = criarOpenAIFalsa(roteiro);
  const executor = createToolExecutor({ repo, logger });
  const ai = createAiService({ client, env, executor, logger });
  const intake = createMessageIntake({ repo, logger });
  const conversation = createConversationService({ repo, ai, whatsapp, intake, env, logger, rateLimiter: createRateLimiter(limite) });
  return { repo, client, whatsapp, conversation, logs };
}

describe('abrir chamado', () => {
  it('faltam dados: a IA pergunta e NADA é gravado', async () => {
    const s = montar({ roteiro: [dizer('Qual é o local exato e qual equipamento está com defeito?')] });
    await s.conversation.handleMessage(msg(ANA, 'o ar condicionado está com defeito'));
    expect(ultima(s, ANA)).toMatch(/local/i);
    expect(s.repo.chamados).toHaveLength(0);
  });

  it('AGILIDADE: tudo numa mensagem só = chamado aberto na hora, com confirmação do sistema', async () => {
    const s = montar({ roteiro: [pedirFerramenta('abrir_chamado', arCompleto), dizer('Pronto!')] });
    const r = await s.conversation.handleMessage(msg(ANA, 'o ar da sala de reuniões do 2º andar não está refrigerando'));

    expect(r).toMatchObject({ status: 'respondida', entregue: true, chamados: 1 });
    expect(s.client.requests).toHaveLength(2); // 1) a IA pede a ferramenta, 2) conclui
    const chamado = s.repo.chamados[0];
    const resposta = ultima(s, ANA);
    expect(resposta).toContain(chamado.protocol);
    expect(resposta).toContain('Sala de reuniões');
    expect(resposta).toContain('Prioridade sugerida');
  });

  it('o protocolo vem do SISTEMA: o que a IA escreve (inclusive protocolo inventado) é ignorado', async () => {
    const s = montar({ roteiro: [pedirFerramenta('abrir_chamado', arCompleto), dizer('Pronto! Seu chamado é o MNT-2026-999999')] });
    await s.conversation.handleMessage(msg(ANA, 'ar quebrado'));
    expect(ultima(s, ANA)).toContain('MNT-2026-000001');
    expect(ultima(s, ANA)).not.toContain('999999');
  });

  it('em duas mensagens: a IA recebe o histórico e a conversa recomeça depois do chamado', async () => {
    const s = montar({ roteiro: [dizer('Qual o local?'), pedirFerramenta('abrir_chamado', arCompleto), dizer('ok')] });
    await s.conversation.handleMessage(msg(ANA, 'o ar condicionado parou'));
    await s.conversation.handleMessage(msg(ANA, 'sala de reuniões do 2º andar'));

    expect(s.client.requests[1].input.map((i) => i.content)).toEqual(['o ar condicionado parou', 'Qual o local?', 'sala de reuniões do 2º andar']);
    expect(s.repo.estado.sessoes[0].encerrada).toBe(true); // assunto encerrado
  });

  it('a prioridade é decidida pelas regras da empresa, não pela IA', async () => {
    const s = montar({ roteiro: [pedirFerramenta('abrir_chamado', { categoria: 'Hidráulica', local: 'Banheiro 2', equipamento: 'Torneira', descricao: 'vazamento constante' }), dizer('ok')] });
    await s.conversation.handleMessage(msg(ANA, 'torneira vazando no banheiro 2'));
    expect(s.repo.chamados[0].priority).toBe('alta');
  });
});

describe('segurança: emergências', () => {
  it('risco elétrico: orienta, abre chamado CRÍTICO e avisa a equipe, sem usar a IA', async () => {
    const s = montar();
    const r = await s.conversation.handleMessage(msg(ANA, 'levei um choque na tomada do corredor!'));

    expect(r.status).toBe('emergencia');
    expect(s.client.requests).toHaveLength(0); // a IA nem foi chamada
    const chamado = s.repo.chamados[0];
    expect(chamado).toMatchObject({ priority: 'critica', category: 'Elétrica' });

    const resposta = ultima(s, ANA);
    expect(resposta).toMatch(/Afaste-se/i);
    expect(resposta).toMatch(/193/);
    expect(resposta).toContain(chamado.protocol);

    const alerta = ultima(s, EQUIPE);
    expect(alerta).toContain(chamado.protocol);
    expect(alerta).toContain(ANA);
  });

  it('sem contato da equipe cadastrado: pede que a pessoa avise por telefone', async () => {
    const s = montar({ env: criarEnvDeTeste() });
    await s.conversation.handleMessage(msg(ANA, 'tem fogo na copa'));
    expect(ultima(s, ANA)).toMatch(/Avise também a administração/);
  });

  it('banco fora do ar durante a emergência: a orientação de segurança sai, SEM afirmar registro', async () => {
    const s = montar({ opcoesRepo: { falharAoGravar: true } });
    await s.conversation.handleMessage(msg(ANA, 'sinto cheiro de gás'));
    const resposta = ultima(s, ANA);
    expect(resposta).toMatch(/193/);
    expect(resposta).toMatch(/Não consegui registrar/);
    expect(resposta).not.toMatch(/protocolo \*MNT/);
  });
});

describe('falhas e travas de segurança', () => {
  it('banco falha ao gravar: a pessoa é avisada e NENHUM protocolo é citado', async () => {
    const s = montar({ roteiro: [pedirFerramenta('abrir_chamado', arCompleto), dizer('Pronto! Chamado registrado com sucesso.')], opcoesRepo: { falharAoGravar: true } });
    await s.conversation.handleMessage(msg(ANA, 'ar quebrado na sala de reuniões'));
    const resposta = ultima(s, ANA);
    expect(resposta).toMatch(/nenhum protocolo foi gerado/);
    expect(resposta).not.toMatch(/MNT-|registrado com sucesso/);
    expect(s.repo.chamados).toHaveLength(0);
  });

  it('a IA afirma "registrei" sem ter gravado nada: a barreira troca o texto', async () => {
    const s = montar({ roteiro: [dizer('Registrei seu chamado, a equipe já foi avisada!')] });
    await s.conversation.handleMessage(msg(ANA, 'ar quebrado'));
    expect(ultima(s, ANA)).toMatch(/Ainda não registrei/);
    expect(s.logs.join('')).toContain('substituído pela barreira');
  });

  it('OpenAI fora do ar: mensagem educada e o sistema continua funcionando', async () => {
    const s = montar({ roteiro: [new Error('503 Service Unavailable'), dizer('voltei!')] });
    const r1 = await s.conversation.handleMessage(msg(ANA, 'olá'));
    expect(r1.status).toBe('ia_indisponivel');
    expect(ultima(s, ANA)).toMatch(/instabilidade/);
    const r2 = await s.conversation.handleMessage(msg(ANA, 'olá de novo'));
    expect(r2.status).toBe('respondida');
  });

  it('banco fora do ar logo na entrada: avisa a pessoa e não chama a IA', async () => {
    const s = montar();
    s.repo.estado.falhar.add('claimMessage');
    await s.conversation.handleMessage(msg(ANA, 'oi'));
    expect(s.client.requests).toHaveLength(0);
    expect(ultima(s, ANA)).toMatch(/instabilidade/);
  });

  it('falha no envio pelo WhatsApp: registra e segue, sem derrubar nada', async () => {
    const s = montar({ roteiro: [dizer('oi!')], whatsapp: criarWhatsAppFalso({ falharPara: () => true }) });
    const r = await s.conversation.handleMessage(msg(ANA, 'oi'));
    expect(r).toMatchObject({ status: 'respondida', entregue: false });
  });
});

describe('mensagens repetidas e excesso', () => {
  it('a mesma mensagem reenviada pela Meta é tratada uma vez só', async () => {
    const s = montar({ roteiro: [pedirFerramenta('abrir_chamado', arCompleto), dizer('ok'), dizer('não deveria ser usada')] });
    const repetida = msg(ANA, 'ar quebrado na sala de reuniões', 'wamid.IGUAL');
    await s.conversation.handleMessage(repetida);
    const r2 = await s.conversation.handleMessage(repetida);
    expect(r2.status).toBe('duplicada');
    expect(s.repo.chamados).toHaveLength(1);
    expect(s.whatsapp.enviadas).toHaveLength(1);
  });

  it('muitas mensagens em pouco tempo: para de chamar a IA e avisa uma única vez', async () => {
    const s = montar({ roteiro: [dizer('1'), dizer('2')], limite: { max: 2, windowSeconds: 60 } });
    for (let i = 0; i < 5; i += 1) await s.conversation.handleMessage(msg(ANA, `mensagem ${i}`));
    expect(s.client.requests).toHaveLength(2);
    expect(s.whatsapp.enviadas.filter((e) => /muitas mensagens/.test(e.texto))).toHaveLength(1);
  });
});

describe('consulta e privacidade', () => {
  it('a pessoa consulta o próprio chamado', async () => {
    const s = montar({ roteiro: [pedirFerramenta('abrir_chamado', arCompleto), dizer('ok'), pedirFerramenta('consultar_chamado', { protocolo: 'MNT-2026-000001' }), dizer('Seu chamado MNT-2026-000001 está Aberto.')] });
    await s.conversation.handleMessage(msg(ANA, 'ar quebrado na sala de reuniões'));
    await s.conversation.handleMessage(msg(ANA, 'status MNT-2026-000001'));
    expect(ultima(s, ANA)).toContain('MNT-2026-000001');
    const resultadoDaFerramenta = JSON.parse(s.client.requests[3].input.at(-1).output);
    expect(resultadoDaFerramenta.encontrado).toBe(true);
    expect(JSON.stringify(resultadoDaFerramenta)).not.toContain(ANA);
  });

  it('ISOLAMENTO: outra pessoa não acessa o chamado, e a conversa de uma não vaza para a outra', async () => {
    const s = montar({ roteiro: [pedirFerramenta('abrir_chamado', arCompleto), dizer('ok'), pedirFerramenta('consultar_chamado', { protocolo: 'MNT-2026-000001' }), dizer('Não encontrei esse protocolo para o seu número.')] });
    await s.conversation.handleMessage(msg(ANA, 'ar quebrado na sala de reuniões'));
    await s.conversation.handleMessage(msg(BRUNO, 'status MNT-2026-000001'));

    expect(JSON.parse(s.client.requests[3].input.at(-1).output).encontrado).toBe(false);
    expect(JSON.stringify(s.client.requests[2].input)).not.toContain('ar quebrado'); // histórico da Ana não vai para o Bruno
  });

  it('LGPD: os logs não contêm o texto das mensagens nem o telefone completo', async () => {
    const s = montar({ roteiro: [dizer('ok')] });
    await s.conversation.handleMessage(msg(ANA, 'texto-secreto-do-usuario'));
    const tudo = s.logs.join('');
    expect(tudo).not.toContain('texto-secreto-do-usuario');
    expect(tudo).not.toContain(ANA);
  });
});
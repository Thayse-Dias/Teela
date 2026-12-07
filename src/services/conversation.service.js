import { detectEmergency, buildSafetyMessage } from './safety.service.js';
import { formatConfirmation, formatDraftPrompt, registrarChamado } from './ticket.service.js';
import { guardModelText } from './guard.service.js';
import { isConfirmation, isRejection } from '../utils/confirmation.js';
import { createKeyedQueue } from '../utils/keyed-queue.js';

const MENSAGENS_DE_HISTORICO = 12; // quantas mensagens anteriores a IA recebe

/**
 * A CONVERSA: o caminho completo de uma mensagem, do recebimento à resposta.
 *
 *   repetida? → muitas mensagens? → EMERGÊNCIA? → aguardando confirmação? → histórico → IA → resposta conferida → envio
 *
 * Regra de ouro: o protocolo só existe depois de o chamado ter sido gravado no banco, e a mensagem com o
 * protocolo é montada pelo SISTEMA. O texto que a IA escreve nunca "prova" que algo foi registrado.
 */
export function createConversationService({ repo, ai, whatsapp, intake, env, logger, rateLimiter }) {
  const fila = createKeyedQueue();
  const contato = env.human.label;

  const MSG = {
    instabilidade: `Desculpe, estou com uma instabilidade no momento e não consegui processar sua mensagem. Tente novamente em alguns minutos. Se for urgente, fale com ${contato}.`,
    muitasMensagens: 'Recebi muitas mensagens em pouco tempo. Aguarde alguns minutos e continue, por favor.',
    falhaAoGravar: `Não consegui registrar o chamado agora por uma falha temporária: *nenhum protocolo foi gerado*. Responda *sim* para tentar de novo ou fale com ${contato}.`,
    corrigir: 'Tudo bem, não registrei nada. O que devo corrigir: o local, o equipamento ou o problema?',
  };

  /** Decide o texto que será enviado depois de a IA trabalhar. */
  function comporResposta({ text, turn, excedeu }) {
    // Chamado gravado: a mensagem é do SISTEMA (com o protocolo verdadeiro), não da IA.
    if (turn.tickets.length > 0) return turn.tickets.map(formatConfirmation).join('\n\n');
    // Dados entendidos, aguardando o "sim" da pessoa: a pergunta também é do SISTEMA.
    if (turn.rascunho) return formatDraftPrompt(turn.rascunho);
    if (turn.falhaPersistencia) return MSG.falhaAoGravar;
    if (excedeu) return MSG.instabilidade;

    // Texto da IA: passa pela barreira (bloqueia protocolo inventado e "registrei" sem registro)
    const conferido = guardModelText(text, turn);
    if (conferido.replaced) logger.warn({ motivo: conferido.reason }, 'Texto da IA substituído pela barreira de segurança');
    return conferido.text;
  }

  /** Guarda a resposta no histórico e envia. */
  async function responder(msg, sessao, resposta, extra = {}) {
    await repo.addMessage(sessao.id, 'assistant', resposta).catch((err) => logger.error({ err }, 'Falha ao guardar a resposta'));
    const envio = await whatsapp.sendText(msg.from, resposta);
    return { status: 'respondida', entregue: envio.ok, chamados: 0, ...extra };
  }

  async function tratarEmergencia(msg, emergencia) {
    logger.warn({ tipo: emergencia.type, from: msg.from }, 'Emergência detectada');
    const partes = [buildSafetyMessage(emergencia.type)];
    let sessao = null;
    let chamado = null;
    let equipeAvisada = false;

    try {
      sessao = await repo.getOrCreateSession(msg.from, env.sessionTtlMinutes);
      await repo.addMessage(sessao.id, 'user', msg.text);
    } catch (err) {
      logger.error({ err }, 'Falha ao guardar a conversa de emergência');
    }

    try {
      chamado = await repo.createTicket({
        phone: msg.from,
        categoria: emergencia.category,
        prioridade: 'critica',
        motivoPrioridade: 'situação de emergência detectada automaticamente',
        local: 'não informado',
        equipamento: 'não informado',
        descricao: msg.text,
      });
      if (env.human.number) {
        const alerta = [
          '🚨 *Teela: possível emergência*',
          `Protocolo: ${chamado.protocol} (prioridade crítica)`,
          `Solicitante: +${msg.from}`,
        ].join('\n');
        equipeAvisada = (await whatsapp.sendText(env.human.number, alerta)).ok;
      }
    } catch (err) {
      logger.error({ err }, 'Falha ao registrar o chamado de emergência');
    }

    if (chamado) {
      partes.push(
        `📋 Registrei um chamado *emergencial*: protocolo *${chamado.protocol}*. ` +
          (equipeAvisada ? 'A equipe responsável já foi avisada.' : `Avise também ${contato} por telefone.`),
        'Quando estiver em segurança, me diga o local exato e o que está acontecendo.',
      );
    } else {
      partes.push(`Não consegui registrar o chamado agora. Fale imediatamente com ${contato}.`);
    }

    const resposta = partes.join('\n\n');
    if (sessao) await repo.addMessage(sessao.id, 'assistant', resposta).catch(() => {});
    await whatsapp.sendText(msg.from, resposta);
    return { status: 'emergencia', protocolo: chamado?.protocol ?? null };
  }

  /** A pessoa respondeu "sim" ao "Está correto?": agora sim, gravamos. */
  async function confirmarRascunho(msg, sessao, rascunho) {
    await repo.addMessage(sessao.id, 'user', msg.text);
    try {
      const r = await registrarChamado({ repo, phone: msg.from, dados: rascunho });
      if (!r.ok) {
        await repo.saveDraft(sessao.id, null);
        return await responder(msg, sessao, MSG.corrigir);
      }
      // Gravado: encerra o rascunho e a conversa (a próxima mensagem começa um assunto novo)
      await repo.saveDraft(sessao.id, null);
      await repo.closeSession(sessao.id).catch(() => {});
      return await responder(msg, sessao, formatConfirmation(r.chamado), { chamados: 1 });
    } catch (err) {
      // O banco falhou: o rascunho continua guardado, então outro "sim" tenta de novo
      logger.error({ err }, 'Falha ao gravar o chamado confirmado');
      return await responder(msg, sessao, MSG.falhaAoGravar);
    }
  }

  async function processar(msg) {
    // 1) Mensagem repetida? (a Meta pode reenviar)
    try {
      if ((await intake(msg)).status === 'duplicada') return { status: 'duplicada' };
    } catch (err) {
      logger.error({ err }, 'Falha ao conferir se a mensagem é repetida');
      await whatsapp.sendText(msg.from, MSG.instabilidade);
      return { status: 'erro' };
    }

    // 2) Muitas mensagens? (protege o custo da IA)
    const limite = rateLimiter.check(msg.from);
    if (!limite.allowed) {
      if (limite.shouldNotify) await whatsapp.sendText(msg.from, MSG.muitasMensagens);
      return { status: 'limite' };
    }

    try {
      // 3) Emergência? Resolvida AQUI, antes (e sem depender) da IA, mesmo com uma confirmação pendente
      const emergencia = detectEmergency(msg.text);
      if (emergencia) return await tratarEmergencia(msg, emergencia);

      const sessao = await repo.getOrCreateSession(msg.from, env.sessionTtlMinutes);

      // 4) Estamos esperando o "sim" desta pessoa?
      const rascunho = await repo.getDraft(sessao.id);
      if (rascunho) {
        if (isConfirmation(msg.text)) return await confirmarRascunho(msg, sessao, rascunho);

        // Qualquer outra resposta descarta o rascunho. Se a pessoa corrigiu algo, a IA refaz com o histórico.
        await repo.saveDraft(sessao.id, null);
        if (isRejection(msg.text)) {
          await repo.addMessage(sessao.id, 'user', msg.text);
          return await responder(msg, sessao, MSG.corrigir);
        }
      }

      // 5) Conversa normal: histórico + IA
      const historico = await repo.getHistory(sessao.id, MENSAGENS_DE_HISTORICO);
      await repo.addMessage(sessao.id, 'user', msg.text);

      let saida;
      try {
        saida = await ai.respond({ phone: msg.from, history: historico, userText: msg.text });
      } catch (err) {
        logger.error({ err }, 'A IA não respondeu');
        await whatsapp.sendText(msg.from, MSG.instabilidade);
        return { status: 'ia_indisponivel' };
      }

      // 6) A IA entendeu os dados e o sistema vai pedir a confirmação: guardamos o rascunho
      if (saida.turn.rascunho && saida.turn.tickets.length === 0) {
        await repo.saveDraft(sessao.id, saida.turn.rascunho);
      }

      // 7) Resposta conferida pelo sistema
      const resposta = comporResposta(saida);

      // Chamado aberto = assunto encerrado: a próxima mensagem começa uma conversa nova
      if (saida.turn.chamadosCriados > 0) await repo.closeSession(sessao.id).catch(() => {});

      return await responder(msg, sessao, resposta, { chamados: saida.turn.chamadosCriados });
    } catch (err) {
      logger.error({ err }, 'Falha ao tratar a mensagem');
      await whatsapp.sendText(msg.from, MSG.instabilidade);
      return { status: 'erro' };
    }
  }

  /** Mensagens da mesma pessoa são tratadas uma de cada vez. */
  function handleMessage(msg) {
    return fila.run(msg.from, () => processar(msg));
  }

  return { handleMessage };
}

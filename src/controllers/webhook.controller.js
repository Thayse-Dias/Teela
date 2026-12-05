import crypto from 'node:crypto';
import { isValidSignature } from '../utils/signature.js';
import { extractMessages } from '../utils/message-parser.js';

function tokensIguais(a, b) {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * Controller = recebe a requisição HTTP, valida e decide o que fazer.
 * `onMessage` é a função que trata cada mensagem (hoje só registra no log; depois será a IA).
 */
export function createWebhookController({ env, logger, onMessage }) {
  const emAndamento = new Set();

  /** GET /webhook: a Meta pergunta "esse endereço é seu?" */
  function verify(req, res) {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && tokensIguais(token, env.whatsapp.verifyToken)) {
      return res.status(200).type('text/plain').send(String(challenge ?? ''));
    }
    logger.warn('Verificação do webhook recusada');
    return res.sendStatus(403);
  }

  async function processPayload(payload) {
    for (const msg of extractMessages(payload)) {
      if (!msg.processable) {
        logger.info({ type: msg.type }, 'Mensagem ignorada (vazia ou tipo não suportado)');
        continue;
      }
      // Nunca registramos o TEXTO da mensagem, só metadados
      logger.info({ from: msg.from, messageId: msg.id, length: msg.text.length }, 'Mensagem recebida');
      try {
        await onMessage(msg);
      } catch (err) {
        logger.error({ err }, 'Falha ao tratar a mensagem');
      }
    }
  }

  /** POST /webhook: chegou uma mensagem */
  function receive(req, res) {
    const bruto = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

    if (!isValidSignature(bruto, req.get('x-hub-signature-256'), env.whatsapp.appSecret)) {
      logger.warn('Webhook com assinatura inválida (bloqueado)');
      return res.status(401).json({ error: 'assinatura_invalida' });
    }

    let payload;
    try {
      payload = JSON.parse(bruto.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'json_invalido' });
    }

    // Responde AGORA para a Meta não reenviar; o processamento continua em segundo plano
    res.sendStatus(200);

    const tarefa = processPayload(payload).catch((err) => logger.error({ err }, 'Falha ao processar o payload'));
    emAndamento.add(tarefa);
    tarefa.finally(() => emAndamento.delete(tarefa));
    return undefined;
  }

  /** Espera terminar o que está em andamento (usado nos testes) */
  async function drain() {
    while (emAndamento.size > 0) await Promise.allSettled([...emAndamento]);
  }

  return { verify, receive, drain };
}
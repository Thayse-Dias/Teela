import { maskPhone } from '../utils/logger.js';

const TAMANHO_MAXIMO = 4000; // o WhatsApp aceita até 4096 caracteres por mensagem

/** Divide um texto muito longo em partes, preferindo cortar numa quebra de linha. */
function dividir(texto) {
  if (texto.length <= TAMANHO_MAXIMO) return [texto];
  const partes = [];
  let resto = texto;
  while (resto.length > TAMANHO_MAXIMO) {
    let corte = resto.lastIndexOf('\n', TAMANHO_MAXIMO);
    if (corte < TAMANHO_MAXIMO / 2) corte = TAMANHO_MAXIMO;
    partes.push(resto.slice(0, corte));
    resto = resto.slice(corte).trimStart();
  }
  if (resto) partes.push(resto);
  return partes;
}

/**
 * Envio de mensagens pela WhatsApp Cloud API (Graph API da Meta).
 * Nunca lança erro: se falhar, registra no log e devolve { ok: false }.
 */
export function createWhatsAppService({ env, logger, fetchImpl = globalThis.fetch }) {
  const url = `https://graph.facebook.com/${env.whatsapp.apiVersion}/${env.whatsapp.phoneNumberId}/messages`;

  async function enviarUma(para, corpo) {
    const resposta = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.whatsapp.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: para, type: 'text', text: { body: corpo, preview_url: false } }),
      signal: AbortSignal.timeout(10_000), // desiste em 10 segundos
    });
    if (!resposta.ok) {
      const erro = new Error(`A API do WhatsApp respondeu ${resposta.status}`);
      erro.status = resposta.status;
      throw erro;
    }
  }

  async function sendText(para, texto) {
    // MODO SIMULADO: sem credenciais da Meta, mostramos a resposta no terminal (só para desenvolvimento)
    if (env.whatsapp.simulated) {
      console.log(`\n📨 [MODO SIMULADO] Resposta que seria enviada para ${maskPhone(para)}:\n${'─'.repeat(50)}\n${texto}\n${'─'.repeat(50)}\n`);
      return { ok: true, simulated: true };
    }

    try {
      for (const parte of dividir(String(texto))) {
        try {
          await enviarUma(para, parte);
        } catch (erro) {
          // Erro nosso (400, 401, 403…): repetir não adianta. Erro passageiro (429, 5xx, rede): tenta mais uma vez.
          if (erro.status && erro.status < 500 && erro.status !== 429) throw erro;
          await enviarUma(para, parte);
        }
      }
      return { ok: true };
    } catch (erro) {
      logger.error({ to: para, err: erro }, 'Falha ao enviar mensagem pelo WhatsApp');
      return { ok: false, error: erro.message };
    }
  }

  return { sendText };
}
/**
 * O payload da Meta é uma "boneca russa": entry > changes > value > messages.
 * Esta função abre tudo e devolve uma lista simples de mensagens.
 * Eventos de "entregue/lido" não têm `messages` e são ignorados.
 */

const TAMANHO_MAXIMO = 1000;

function limparTexto(texto) {
  return String(texto ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '') // caracteres invisíveis de controle
    .trim()
    .slice(0, TAMANHO_MAXIMO);
}

export function extractMessages(payload) {
  const mensagens = [];
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.entry)) return mensagens;

  for (const entry of payload.entry) {
    for (const change of entry?.changes ?? []) {
      for (const m of change?.value?.messages ?? []) {
        if (!m?.id || !m?.from) continue;

        const type = String(m.type ?? 'unknown');
        const text = type === 'text' ? limparTexto(m.text?.body) : '';

        mensagens.push({
          id: String(m.id),
          from: String(m.from),
          type,
          text,
          // Só processamos mensagens de texto que tenham algum conteúdo
          processable: type === 'text' && text.length > 0,
        });
      }
    }
  }
  return mensagens;
}
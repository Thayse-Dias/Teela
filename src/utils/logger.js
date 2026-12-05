import pino from 'pino';

// Regra de ouro (LGPD): o log mostra O QUE aconteceu, nunca o CONTEÚDO das conversas
// nem dados pessoais completos.

const CAMPOS_DE_TELEFONE = /^(phone|from|to|telefone|wa_id|requesterPhone)$/i;

/** Esconde todos os dígitos, menos os 4 últimos: 5582999990000 -> *********0000 */
export function maskPhone(valor) {
  const texto = String(valor ?? '');
  return texto.length <= 4 ? '****' : '*'.repeat(texto.length - 4) + texto.slice(-4);
}

function mascararTelefones(obj, nivel = 0) {
  // Erros passam intactos (o Pino sabe formatá-los); só varremos objetos comuns
  if (obj === null || typeof obj !== 'object' || obj instanceof Error || nivel > 3) return obj;
  const copia = Array.isArray(obj) ? [] : {};
  for (const [chave, valor] of Object.entries(obj)) {
    copia[chave] = CAMPOS_DE_TELEFONE.test(chave) ? maskPhone(valor) : mascararTelefones(valor, nivel + 1);
  }
  return copia;
}

export function createLogger({ level = 'info', destination } = {}) {
  return pino(
    {
      level,
      // Segredos: o Pino troca o valor por [REDACTED]
      redact: {
        paths: [
          'accessToken',
          'apiKey',
          'password',
          'authorization',
          '*.accessToken',
          '*.apiKey',
          '*.password',
          '*.authorization',
          'headers.authorization',
        ],
        censor: '[REDACTED]',
      },
      // Telefones: mascarados antes de escrever
      formatters: { log: (obj) => mascararTelefones(obj) },
    },
    destination,
  );
}

// Lê e valida as variáveis de ambiente em um único lugar.

const OBRIGATORIAS = [
  'OPENAI_API_KEY',
  'DATABASE_URL',
  'WHATSAPP_VERIFY_TOKEN',
  'WHATSAPP_APP_SECRET',
];

const OBRIGATORIAS_EM_PRODUCAO = [
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
];

// Valida somente as variáveis solicitadas.
export function validateEnv(required, source = process.env) {
  const faltando = required.filter((nome) => !source[nome]?.trim());

  if (faltando.length > 0) {
    throw new Error(
      `Variáveis de ambiente ausentes: ${faltando.join(', ')}`
    );
  }
}

// Lê um número inteiro positivo; se não for válido, usa o padrão.
function inteiro(valor, padrao) {
  const n = Number.parseInt(valor ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

export function loadEnv(source = process.env) {
  const exigidas =
    source.NODE_ENV === 'production'
      ? [...OBRIGATORIAS, ...OBRIGATORIAS_EM_PRODUCAO]
      : OBRIGATORIAS;

  validateEnv(exigidas, source);

  const accessToken = source.WHATSAPP_ACCESS_TOKEN || null;
  const phoneNumberId = source.WHATSAPP_PHONE_NUMBER_ID || null;

  return Object.freeze({
    nodeEnv: source.NODE_ENV ?? 'development',
    port: Number(source.PORT) || 3000,
    logLevel: source.LOG_LEVEL ?? 'info',

    whatsapp: Object.freeze({
      verifyToken: source.WHATSAPP_VERIFY_TOKEN,
      appSecret: source.WHATSAPP_APP_SECRET,
      accessToken,
      phoneNumberId,
      apiVersion: source.WHATSAPP_API_VERSION ?? 'v22.0',
      simulated: !accessToken || !phoneNumberId,
    }),

    openai: Object.freeze({
      apiKey: source.OPENAI_API_KEY,
      model: source.OPENAI_MODEL ?? 'gpt-4o-mini',
    }),

    database: Object.freeze({
      url: source.DATABASE_URL,
      ssl: ['true', '1'].includes(
        String(source.DATABASE_SSL ?? '').toLowerCase()
      ),
    }),

    human: Object.freeze({
      number: String(source.HUMAN_CONTACT_NUMBER ?? '')
        .replace(/\D/g, '') || null,
      label: source.HUMAN_CONTACT_LABEL ?? 'a administração',
    }),

    sessionTtlMinutes: inteiro(source.SESSION_TTL_MINUTES, 120),

    rateLimit: Object.freeze({
      max: inteiro(source.RATE_LIMIT_MAX, 20),
      windowSeconds: inteiro(source.RATE_LIMIT_WINDOW_SECONDS, 600),
    }),
  });
}

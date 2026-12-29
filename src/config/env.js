// Lê e valida as variáveis de ambiente em um único lugar.
// Permite utilizar OpenAI ou Groq.

const OBRIGATORIAS = [
  'DATABASE_URL',
  'WHATSAPP_VERIFY_TOKEN',
  'WHATSAPP_APP_SECRET',
];

// Em produção, o Teela precisa conseguir ENVIAR mensagens de verdade.
const OBRIGATORIAS_EM_PRODUCAO = [
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
];

function inteiro(valor, padrao) {
  const n = Number.parseInt(valor ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

export function loadEnv(source = process.env) {
  const segredoDoPainel = source.ADMIN_SESSION_SECRET ?? '';

  if (segredoDoPainel && segredoDoPainel.length < 32) {
    throw new Error(
      'ADMIN_SESSION_SECRET precisa ter pelo menos 32 caracteres (veja como gerar no README)'
    );
  }

  const provedor = (
    source.AI_PROVIDER ||
    (source.GROQ_API_KEY ? 'groq' : 'openai')
  ).toLowerCase();

  if (!['groq', 'openai'].includes(provedor)) {
    throw new Error('AI_PROVIDER deve ser "groq" ou "openai".');
  }

  const apiKey =
    provedor === 'groq'
      ? source.GROQ_API_KEY
      : source.OPENAI_API_KEY;

  const nomeChave =
    provedor === 'groq'
      ? 'GROQ_API_KEY'
      : 'OPENAI_API_KEY';

  const exigidas = [
    ...OBRIGATORIAS,
    nomeChave,
    ...(source.NODE_ENV === 'production'
      ? OBRIGATORIAS_EM_PRODUCAO
      : []),
  ];

  const faltando = exigidas.filter((nome) => !source[nome]);

  if (faltando.length > 0) {
    throw new Error(
      `Variáveis de ambiente ausentes: ${faltando.join(', ')}`
    );
  }

  const accessToken = source.WHATSAPP_ACCESS_TOKEN || null;
  const phoneNumberId = source.WHATSAPP_PHONE_NUMBER_ID || null;

  const configuracaoIA = {
    apiKey,
    model:
      provedor === 'groq'
        ? source.GROQ_MODEL || 'openai/gpt-oss-120b'
        : source.OPENAI_MODEL || 'gpt-4o-mini',
    ...(provedor === 'groq'
      ? { baseURL: 'https://api.groq.com/openai/v1' }
      : {}),
  };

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

    openai: Object.freeze(configuracaoIA),

    aiProvider: provedor,

    database: Object.freeze({
      url: source.DATABASE_URL,
      ssl: ['true', '1'].includes(
        String(source.DATABASE_SSL ?? '').toLowerCase()
      ),
      sslCaPath: source.DATABASE_SSL_CA_PATH || null,
    }),

    human: Object.freeze({
      number: String(source.HUMAN_CONTACT_NUMBER ?? '').replace(/\D/g, '') || null,
      label: source.HUMAN_CONTACT_LABEL ?? 'a administração',
    }),

    admin: Object.freeze({
      enabled: Boolean(segredoDoPainel),
      sessionSecret: segredoDoPainel,
      sessionHours: inteiro(source.ADMIN_SESSION_HOURS, 8),
      secureCookie: source.ADMIN_COOKIE_SECURE
        ? ['true', '1'].includes(
            String(source.ADMIN_COOKIE_SECURE).toLowerCase()
          )
        : source.NODE_ENV === 'production',
    }),

    confirmarAntesDeAbrir: !['false', '0'].includes(
      String(source.CONFIRMAR_ANTES_DE_ABRIR ?? 'true').toLowerCase()
    ),

    sessionTtlMinutes: inteiro(source.SESSION_TTL_MINUTES, 120),

    rateLimit: Object.freeze({
      max: inteiro(source.RATE_LIMIT_MAX, 20),
      windowSeconds: inteiro(source.RATE_LIMIT_WINDOW_SECONDS, 600),
    }),
  });
}
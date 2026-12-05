<<<<<<< HEAD
// Lê e valida as variáveis de ambiente em um único lugar.
// Se algo obrigatório estiver faltando, o sistema avisa logo ao iniciar (e não no meio de um atendimento).

const OBRIGATORIAS = ['OPENAI_API_KEY', 'DATABASE_URL', 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET'];

// Em produção, o Teela precisa conseguir ENVIAR mensagens de verdade
const OBRIGATORIAS_EM_PRODUCAO = ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'];

// Lê um número inteiro positivo; se não for válido, usa o padrão
=======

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
>>>>>>> origin/main
function inteiro(valor, padrao) {
  const n = Number.parseInt(valor ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

export function loadEnv(source = process.env) {
<<<<<<< HEAD
  // Painel administrativo: só liga se existir um segredo para assinar as sessões
  const segredoDoPainel = source.ADMIN_SESSION_SECRET ?? '';
  if (segredoDoPainel && segredoDoPainel.length < 32) {
    throw new Error('ADMIN_SESSION_SECRET precisa ter pelo menos 32 caracteres (veja como gerar no README)');
  }

  const exigidas = source.NODE_ENV === 'production' ? [...OBRIGATORIAS, ...OBRIGATORIAS_EM_PRODUCAO] : OBRIGATORIAS;
  const faltando = exigidas.filter((nome) => !source[nome]);
  if (faltando.length > 0) {
    throw new Error(`Variáveis de ambiente ausentes: ${faltando.join(', ')}`);
  }
=======
  const exigidas =
    source.NODE_ENV === 'production'
      ? [...OBRIGATORIAS, ...OBRIGATORIAS_EM_PRODUCAO]
      : OBRIGATORIAS;

  validateEnv(exigidas, source);
>>>>>>> origin/main

  const accessToken = source.WHATSAPP_ACCESS_TOKEN || null;
  const phoneNumberId = source.WHATSAPP_PHONE_NUMBER_ID || null;

  return Object.freeze({
    nodeEnv: source.NODE_ENV ?? 'development',
    port: Number(source.PORT) || 3000,
    logLevel: source.LOG_LEVEL ?? 'info',
<<<<<<< HEAD
=======

>>>>>>> origin/main
    whatsapp: Object.freeze({
      verifyToken: source.WHATSAPP_VERIFY_TOKEN,
      appSecret: source.WHATSAPP_APP_SECRET,
      accessToken,
      phoneNumberId,
      apiVersion: source.WHATSAPP_API_VERSION ?? 'v22.0',
<<<<<<< HEAD
      // Sem token e sem ID do número, o Teela não envia nada de verdade: só mostra a resposta no terminal.
      simulated: !accessToken || !phoneNumberId,
    }),
=======
      simulated: !accessToken || !phoneNumberId,
    }),

>>>>>>> origin/main
    openai: Object.freeze({
      apiKey: source.OPENAI_API_KEY,
      model: source.OPENAI_MODEL ?? 'gpt-4o-mini',
    }),
<<<<<<< HEAD
    database: Object.freeze({
      url: source.DATABASE_URL,
      // Supabase exige conexão criptografada (SSL). Em um PostgreSQL local, deixe false.
      ssl: ['true', '1'].includes(String(source.DATABASE_SSL ?? '').toLowerCase()),
    }),
    // Pessoa que recebe o alerta quando acontece uma emergência (opcional)
    human: Object.freeze({
      number: String(source.HUMAN_CONTACT_NUMBER ?? '').replace(/\D/g, '') || null,
      label: source.HUMAN_CONTACT_LABEL ?? 'a administração',
    }),
    admin: Object.freeze({
      enabled: Boolean(segredoDoPainel),
      sessionSecret: segredoDoPainel,
      sessionHours: inteiro(source.ADMIN_SESSION_HOURS, 8), // por quanto tempo o login vale
      // Cookie "Secure" só trafega por HTTPS. Em produção é obrigatório; no seu computador (http) fica desligado.
      secureCookie: source.ADMIN_COOKIE_SECURE
        ? ['true', '1'].includes(String(source.ADMIN_COOKIE_SECURE).toLowerCase())
        : source.NODE_ENV === 'production',
    }),
    sessionTtlMinutes: inteiro(source.SESSION_TTL_MINUTES, 120), // depois de quanto tempo parada a conversa "recomeça"
    rateLimit: Object.freeze({
      max: inteiro(source.RATE_LIMIT_MAX, 20), // no máximo 20 mensagens...
      windowSeconds: inteiro(source.RATE_LIMIT_WINDOW_SECONDS, 600), // ...a cada 10 minutos, por pessoa
    }),
  });
}
=======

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
>>>>>>> origin/main

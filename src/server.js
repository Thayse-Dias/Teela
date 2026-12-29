import 'dotenv/config';
import { loadEnv } from './config/env.js';
import { createPool } from './config/database.js';
import { createOpenAIClient } from './config/openai.js';
import { createLogger } from './utils/logger.js';
import { createRateLimiter } from './utils/rate-limiter.js';
import { createRepository } from './repositories/pg.repository.js';
import { createWhatsAppService } from './services/whatsapp.service.js';
import { createMessageIntake } from './services/message-intake.js';
import { createToolExecutor } from './services/agent-tools.js';
import { createAiService } from './services/ai.service.js';
import { createConversationService } from './services/conversation.service.js';
import { createAdminRepository } from './repositories/admin.repository.js';
import { createAdminAuthService } from './services/admin-auth.service.js';
import { createAdminRouter } from './routes/admin.routes.js';
import { createApp } from './app.js';

const env = loadEnv();
const logger = createLogger({ level: env.logLevel });
const pool = createPool(env, { logger });
const repo = createRepository(pool);

if (env.nodeEnv === 'production' && env.database.ssl && !env.database.sslCaPath) {
  logger.warn('Conexão com o banco SEM conferir o certificado do servidor. Defina DATABASE_SSL_CA_PATH (veja o README).');
}

// Montagem das peças (cada uma recebe o que precisa; nenhuma conhece as outras por dentro)
const whatsapp = createWhatsAppService({ env, logger });
const intake = createMessageIntake({ repo, logger });
const executor = createToolExecutor({ repo, logger, confirmarAntes: env.confirmarAntesDeAbrir });
const ai = createAiService({ client: createOpenAIClient(env), env, executor, logger });
const rateLimiter = createRateLimiter({ max: env.rateLimit.max, windowSeconds: env.rateLimit.windowSeconds });
const conversation = createConversationService({ repo, ai, whatsapp, intake, env, logger, rateLimiter });

// Painel administrativo: só é ligado se ADMIN_SESSION_SECRET estiver no .env
let adminRouter = null;
if (env.admin.enabled) {
  const adminRepo = createAdminRepository(pool);
  adminRouter = createAdminRouter({ env, adminRepo, authService: createAdminAuthService({ adminRepo }), repo, logger });
} else {
  logger.info('Painel administrativo desligado (defina ADMIN_SESSION_SECRET no .env para ligar)');
}

// Toda mensagem válida que chega pelo webhook vai para a conversa
const app = createApp({ env, logger, repo, onMessage: conversation.handleMessage, adminRouter });

const server = app.listen(env.port, () => {
  logger.info(
    { port: env.port, env: env.nodeEnv, whatsappSimulado: env.whatsapp.simulated, modelo: env.openai.model, confirmaAntes: env.confirmarAntesDeAbrir },
    'Teela iniciada',
  );
  if (env.whatsapp.simulated) {
    logger.warn('WhatsApp em MODO SIMULADO: as respostas aparecem no terminal e NÃO são enviadas de verdade');
  }
});

// Desligamento educado: termina o que está em andamento e fecha as conexões com o banco
async function desligar(sinal) {
  logger.info({ sinal }, 'Desligando…');
  server.close(async () => {
    await app.locals.drain();
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 15_000).unref(); // se travar, força o encerramento
}
process.on('SIGINT', () => desligar('SIGINT'));
process.on('SIGTERM', () => desligar('SIGTERM'));

// Se algo inesperado acontecer, registramos antes de falhar
process.on('unhandledRejection', (err) => logger.error({ err }, 'Promessa rejeitada sem tratamento'));
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Erro inesperado; encerrando');
  process.exit(1);
});
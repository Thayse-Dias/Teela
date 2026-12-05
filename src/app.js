import express from 'express';
import { createWebhookController } from './controllers/webhook.controller.js';
import { createWebhookRouter } from './routes/webhook.routes.js';

<<<<<<< HEAD
export function createApp({ env, logger, repo, onMessage, adminRouter = null }) {
=======
export function createApp({ env, logger, repo, onMessage }) {
>>>>>>> origin/main
  const app = express();
  app.disable('x-powered-by');

  const webhook = createWebhookController({ env, logger, onMessage });
  app.use('/webhook', createWebhookRouter(webhook));

<<<<<<< HEAD
  // Painel administrativo (Passo 9): só existe se estiver configurado
  if (adminRouter) app.use('/admin', adminRouter);

=======
>>>>>>> origin/main
  // "Estou vivo?" Agora também confere se o banco responde.
  app.get('/health', async (_req, res) => {
    try {
      await repo.ping();
      res.json({ status: 'ok' });
    } catch (err) {
      logger.error({ err }, 'Banco de dados indisponível');
      res.status(503).json({ status: 'degradado' });
    }
  });

  // qualquer rota que não existe
  app.use((_req, res) => res.sendStatus(404));

  // erro inesperado: registra e responde sem expor detalhes
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
<<<<<<< HEAD
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'json_invalido', message: 'Corpo da requisição inválido.' } });
=======
>>>>>>> origin/main
    logger.error({ err }, 'Erro não tratado');
    res.status(500).json({ error: 'erro_interno' });
  });

  app.locals.drain = webhook.drain;
  return app;
}
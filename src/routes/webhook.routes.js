import express, { Router } from 'express';

export function createWebhookRouter(controller) {
  const router = Router();

  router.get('/', controller.verify);

  // express.raw: recebe o corpo "cru" (bytes originais). A assinatura é calculada sobre esses bytes;
  // se o Express já tivesse convertido para objeto, a conta não bateria.
  router.post('/', express.raw({ type: () => true, limit: '1mb' }), controller.receive);

  return router;
}
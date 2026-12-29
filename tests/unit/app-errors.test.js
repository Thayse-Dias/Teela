import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/utils/logger.js';
import { criarEnvDeTeste, loggerSilencioso, repoFalso } from '../helpers/test-env.js';

function montar({ logger = loggerSilencioso } = {}) {
  const adminRouter = express.Router();
  adminRouter.use(express.json());
  adminRouter.post('/eco', (req, res) => res.json(req.body));
  adminRouter.get('/explode', () => {
    throw new Error('detalhe interno secreto: senha=abc123');
  });
  return createApp({ env: criarEnvDeTeste(), logger, repo: repoFalso, onMessage: async () => {}, adminRouter });
}

describe('tratamento de erros do app', () => {
  it('corpo JSON quebrado: responde 400 com mensagem clara (e não 500)', async () => {
    const res = await request(montar()).post('/admin/eco').set('Content-Type', 'application/json').send('{quebrado');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('json_invalido');
  });

  it('erro inesperado: responde 500 genérico, SEM vazar detalhes, e registra no log', async () => {
    const linhas = [];
    const logger = createLogger({ level: 'debug', destination: { write: (l) => linhas.push(l) } });
    const res = await request(montar({ logger })).get('/admin/explode');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'erro_interno' });
    expect(JSON.stringify(res.body)).not.toMatch(/secreto|senha|abc123|stack/i);
    expect(linhas.join('')).toContain('Erro não tratado');
  });

  it('rotas que não existem respondem 404 e não expõem a tecnologia usada', async () => {
    const res = await request(montar()).get('/qualquer-coisa');
    expect(res.status).toBe(404);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { criarEnvDeTeste, loggerSilencioso, repoFalso } from '../helpers/test-env.js';

const criar = (repo = repoFalso) =>
  createApp({ env: criarEnvDeTeste(), logger: loggerSilencioso, repo, onMessage: async () => {} });

describe('GET /health', () => {
  it('responde 200 com status ok quando o banco responde', async () => {
    const res = await request(criar()).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('responde 503 (degradado) quando o banco está fora do ar', async () => {
    const repoQuebrado = { ping: async () => { throw new Error('sem conexão'); } };
    const res = await request(criar(repoQuebrado)).get('/health');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'degradado' });
  });

  it('rota inexistente responde 404', async () => {
    const res = await request(criar()).get('/nao-existe');
    expect(res.status).toBe(404);
  });
});
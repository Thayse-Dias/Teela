import { describe, it, expect } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import { createApp } from '../../src/app.js';
import { criarEnvDeTeste, loggerSilencioso, repoFalso, APP_SECRET, VERIFY_TOKEN } from '../helpers/test-env.js';

// Cria o app com um "onMessage" falso que guarda as mensagens recebidas
function criar() {
  const recebidas = [];
  const app = createApp({
    env: criarEnvDeTeste(),
    logger: loggerSilencioso,
    repo: repoFalso,
    onMessage: async (msg) => { recebidas.push(msg); },
  });
  return { app, recebidas };
}

const payload = (mensagens) => ({
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ value: { messages: mensagens } }] }],
});

function assinar(texto) {
  return 'sha256=' + crypto.createHmac('sha256', APP_SECRET).update(texto).digest('hex');
}

function enviar(app, dados, assinatura) {
  const texto = typeof dados === 'string' ? dados : JSON.stringify(dados);
  return request(app)
    .post('/webhook')
    .set('Content-Type', 'application/json')
    .set('x-hub-signature-256', assinatura ?? assinar(texto))
    .send(texto);
}

describe('GET /webhook (verificação da Meta)', () => {
  it('devolve o challenge quando o token está correto', async () => {
    const { app } = criar();
    const res = await request(app).get('/webhook').query({
      'hub.mode': 'subscribe',
      'hub.verify_token': VERIFY_TOKEN,
      'hub.challenge': '4242',
    });
    expect(res.status).toBe(200);
    expect(res.text).toBe('4242');
  });

  it('recusa token errado com 403', async () => {
    const { app } = criar();
    const res = await request(app).get('/webhook').query({
      'hub.mode': 'subscribe',
      'hub.verify_token': 'errado',
      'hub.challenge': '1',
    });
    expect(res.status).toBe(403);
  });
});

describe('POST /webhook', () => {
  it('assinatura inválida: responde 401 e não processa nada', async () => {
    const { app, recebidas } = criar();
    const res = await enviar(app, payload([{ id: 'a', from: '5582999990000', type: 'text', text: { body: 'oi' } }]), 'sha256=' + '0'.repeat(64));
    await app.locals.drain();
    expect(res.status).toBe(401);
    expect(recebidas).toHaveLength(0);
  });

  it('sem cabeçalho de assinatura: responde 401', async () => {
    const { app } = criar();
    const res = await request(app).post('/webhook').set('Content-Type', 'application/json').send('{}');
    expect(res.status).toBe(401);
  });

  it('JSON quebrado com assinatura válida: responde 400', async () => {
    const { app } = criar();
    const res = await enviar(app, '{quebrado');
    expect(res.status).toBe(400);
  });

  it('mensagem válida: responde 200 e entrega a mensagem para o tratamento', async () => {
    const { app, recebidas } = criar();
    const res = await enviar(app, payload([{ id: 'wamid.1', from: '5582999990000', type: 'text', text: { body: 'Meu ar-condicionado parou' } }]));
    await app.locals.drain();
    expect(res.status).toBe(200);
    expect(recebidas).toHaveLength(1);
    expect(recebidas[0]).toMatchObject({ from: '5582999990000', text: 'Meu ar-condicionado parou' });
  });

  it('mensagem vazia ou de imagem: responde 200 e ignora', async () => {
    const { app, recebidas } = criar();
    const res = await enviar(app, payload([
      { id: '1', from: '55', type: 'text', text: { body: '   ' } },
      { id: '2', from: '55', type: 'image' },
    ]));
    await app.locals.drain();
    expect(res.status).toBe(200);
    expect(recebidas).toHaveLength(0);
  });

  it('se o tratamento da mensagem falhar, o servidor continua de pé', async () => {
    const app = createApp({
      env: criarEnvDeTeste(),
      logger: loggerSilencioso,
      repo: repoFalso,
      onMessage: async () => { throw new Error('quebrou'); },
    });
    const res = await enviar(app, payload([{ id: '1', from: '55', type: 'text', text: { body: 'oi' } }]));
    await app.locals.drain();
    expect(res.status).toBe(200);
    expect((await request(app).get('/health')).status).toBe(200);
  });
});
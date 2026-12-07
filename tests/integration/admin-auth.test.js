import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createAdminRouter } from '../../src/routes/admin.routes.js';
import { createAdminAuthService } from '../../src/services/admin-auth.service.js';
import { signSession } from '../../src/utils/session-token.js';
import { criarEnvDeTeste, loggerSilencioso, repoFalso } from '../helpers/test-env.js';
import { criarAdminRepoEmMemoria, SENHA_DE_TESTE } from '../helpers/fake-admin-repo.js';

const SEGREDO = 'segredo-do-painel-'.padEnd(48, 'x');
const CSRF = { 'X-Requested-With': 'teela-admin' };

async function montar() {
  const env = criarEnvDeTeste({ ADMIN_SESSION_SECRET: SEGREDO });
  const adminRepo = criarAdminRepoEmMemoria();
  await adminRepo.criarUsuario({ email: 'ana@x.com', name: 'Ana', role: 'operador' });
  const authService = createAdminAuthService({ adminRepo });
  const adminRouter = createAdminRouter({ env, adminRepo, authService, logger: loggerSilencioso });
  const app = createApp({ env, logger: loggerSilencioso, repo: repoFalso, onMessage: async () => {}, adminRouter });
  return { app, env, adminRepo };
}

const entrar = (app, email = 'ana@x.com', password = SENHA_DE_TESTE) =>
  request(app).post('/admin/api/login').set(CSRF).send({ email, password });

describe('login', () => {
  it('entrada correta: cookie protegido (HttpOnly + SameSite=Strict) e nenhum hash na resposta', async () => {
    const { app } = await montar();
    const res = await entrar(app, 'ANA@x.com'); // maiúsculas no e-mail não atrapalham
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ name: 'Ana', email: 'ana@x.com', role: 'operador' });
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(JSON.stringify(res.body)).not.toMatch(/scrypt|password/i);
  });

  it('senha errada e e-mail inexistente recebem EXATAMENTE a mesma resposta', async () => {
    const { app } = await montar();
    const senhaErrada = await entrar(app, 'ana@x.com', 'senha-errada-123');
    const semConta = await entrar(app, 'ninguem@x.com', 'senha-errada-123');
    expect([senhaErrada.status, semConta.status]).toEqual([401, 401]);
    expect(senhaErrada.body).toEqual(semConta.body);
  });

  it('bloqueia a força bruta: depois de 8 tentativas, nem a senha certa entra (429)', async () => {
    const { app } = await montar();
    let ultima;
    for (let i = 0; i < 9; i += 1) ultima = await entrar(app, 'ana@x.com', `errada-${i}-xxxx`);
    expect(ultima.status).toBe(429);
    expect((await entrar(app)).status).toBe(429);
  });

  it('exige dados completos', async () => {
    const { app } = await montar();
    const res = await request(app).post('/admin/api/login').set(CSRF).send({ email: 'ana@x.com' });
    expect(res.status).toBe(400);
  });

  it('usuário desativado não consegue entrar', async () => {
    const { app, adminRepo } = await montar();
    adminRepo.usuarios[0].active = false;
    expect((await entrar(app)).status).toBe(401);
  });
});

describe('proteção contra CSRF', () => {
  it('sem o cabeçalho de segurança, o pedido é recusado (403)', async () => {
    const { app } = await montar();
    const res = await request(app).post('/admin/api/login').send({ email: 'ana@x.com', password: SENHA_DE_TESTE });
    expect(res.status).toBe(403);
  });

  it('origem de outro site é recusada (403)', async () => {
    const { app } = await montar();
    const res = await request(app).post('/admin/api/login').set(CSRF).set('Origin', 'https://site-malicioso.com').send({ email: 'ana@x.com', password: SENHA_DE_TESTE });
    expect(res.status).toBe(403);
  });
});

describe('sessão', () => {
  it('sem login, /me responde 401', async () => {
    const { app } = await montar();
    expect((await request(app).get('/admin/api/me')).status).toBe(401);
  });

  it('com login, /me devolve quem está logado', async () => {
    const { app } = await montar();
    const agente = request.agent(app); // guarda os cookies, como o navegador
    await agente.post('/admin/api/login').set(CSRF).send({ email: 'ana@x.com', password: SENHA_DE_TESTE });
    const res = await agente.get('/admin/api/me');
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('ana@x.com');
  });

  it('crachá adulterado, vencido ou assinado por outro segredo é recusado', async () => {
    const { app } = await montar();
    const comCookie = (valor) => request(app).get('/admin/api/me').set('Cookie', `teela_admin=${valor}`);
    expect((await comCookie('lixo.lixo')).status).toBe(401);
    expect((await comCookie(signSession({ sub: 1, exp: Date.now() - 1000 }, SEGREDO))).status).toBe(401);
    expect((await comCookie(signSession({ sub: 1, exp: Date.now() + 60_000 }, 'z'.repeat(48)))).status).toBe(401);
  });

  it('se a conta for desativada, o acesso acaba na hora, mesmo com o cookie ainda válido', async () => {
    const { app, adminRepo } = await montar();
    const agente = request.agent(app);
    await agente.post('/admin/api/login').set(CSRF).send({ email: 'ana@x.com', password: SENHA_DE_TESTE });
    expect((await agente.get('/admin/api/me')).status).toBe(200);
    adminRepo.usuarios[0].active = false;
    expect((await agente.get('/admin/api/me')).status).toBe(401);
  });

  it('logout apaga o cookie', async () => {
    const { app } = await montar();
    const res = await request(app).post('/admin/api/logout').set(CSRF);
    expect(res.headers['set-cookie'][0]).toMatch(/Max-Age=0/);
  });
});

describe('cabeçalhos de segurança e painel desligado', () => {
  it('as respostas do painel proíbem scripts de terceiros e uso em iframe', async () => {
    const { app } = await montar();
    const res = await request(app).get('/admin/api/me');
    expect(res.headers['content-security-policy']).toMatch(/script-src 'self'/);
    expect(res.headers['content-security-policy']).toMatch(/frame-ancestors 'none'/);
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('sem ADMIN_SESSION_SECRET o painel nem existe (404)', async () => {
    const app = createApp({ env: criarEnvDeTeste(), logger: loggerSilencioso, repo: repoFalso, onMessage: async () => {} });
    expect((await request(app).get('/admin/api/me')).status).toBe(404);
  });
});

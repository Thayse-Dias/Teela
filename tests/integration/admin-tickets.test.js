import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { describe, it, expect, vi, afterAll } from 'vitest';
import { createAdminRouter } from '../../src/routes/admin.routes.js';
import { COOKIE_NAME, CSRF_HEADER } from '../../src/middleware/admin-auth.js';
import { signSession } from '../../src/utils/session-token.js';
import { createLogger } from '../../src/utils/logger.js';
import { criarEnvDeTeste } from '../helpers/test-env.js';

const SEGREDO = 's'.repeat(40);
const USUARIOS = {
  1: { id: 1, name: 'Leitor', email: 'leitor@teste.com', role: 'leitor', active: true },
  2: { id: 2, name: 'Operador', email: 'operador@teste.com', role: 'operador', active: true },
};

const ticketExemplo = (extra = {}) => ({
  id: 17,
  protocol: 'MNT-2026-0017',
  requesterPhone: '5582911110001',
  category: 'Climatização',
  priority: 'media',
  priorityReason: null,
  status: 'aberto',
  location: 'Quarto 305',
  equipment: 'Ar-condicionado',
  description: 'Não está gelando',
  createdAt: '2026-12-29T12:00:00Z',
  updatedAt: '2026-12-29T12:00:00Z',
  ...extra,
});

function cookiePara(userId) {
  const token = signSession({ sub: userId, exp: Date.now() + 3_600_000 }, SEGREDO);
  return `${COOKIE_NAME}=${token}`;
}

const dirsParaLimpar = [];
afterAll(() => {
  for (const dir of dirsParaLimpar) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function montar(repoOverrides = {}, { staticDir = null } = {}) {
  const logs = [];
  const logger = createLogger({ level: 'debug', destination: { write: (l) => logs.push(l) } });
  const env = criarEnvDeTeste({ ADMIN_SESSION_SECRET: SEGREDO });
  const adminRepo = { getById: vi.fn(async (id) => USUARIOS[id] ?? null) };
  const authService = { authenticate: vi.fn(async () => null) };
  const repo = {
    getTicketSummary: vi.fn(async () => ({
      total: 2,
      byStatus: { aberto: 2, em_andamento: 0, aguardando: 0, concluido: 0, cancelado: 0 },
      criticosAbertos: 1,
      altasAbertas: 0,
    })),
    listTickets: vi.fn(async () => ({
      items: [ticketExemplo(), ticketExemplo({ id: 18, requesterPhone: '1234', priority: 'critica' })],
      total: 2,
      limit: 50,
      offset: 0,
    })),
    getTicketById: vi.fn(async (id) => (id === 17 ? ticketExemplo() : null)),
    updateTicket: vi.fn(async (id, dados) => (id === 17 ? ticketExemplo({ ...dados }) : null)),
    ...repoOverrides,
  };

  const app = express();
  app.use('/admin', createAdminRouter({ env, adminRepo, authService, repo, logger, staticDir }));
  return { app, repo, logs };
}

describe('API de chamados do painel (/admin/api/tickets)', () => {
  it('exige autenticação em todas as rotas de chamados', async () => {
    const { app } = montar();
    expect((await request(app).get('/admin/api/tickets/summary')).status).toBe(401);
    expect((await request(app).get('/admin/api/tickets')).status).toBe(401);
    expect((await request(app).get('/admin/api/tickets/17')).status).toBe(401);
    expect((await request(app).patch('/admin/api/tickets/17').set('X-Requested-With', CSRF_HEADER).send({ status: 'concluido' })).status).toBe(401);
  });

  it('GET /tickets/summary devolve resumo e opções oficiais', async () => {
    const { app } = montar();
    const res = await request(app).get('/admin/api/tickets/summary').set('Cookie', cookiePara(1));
    expect(res.status).toBe(200);
    expect(res.body.summary).toMatchObject({ total: 2, criticosAbertos: 1 });
    expect(res.body.options.categories).toContain('Climatização');
    expect(res.body.options.statusLabels.em_andamento).toBe('Em andamento');
  });

  it('GET /tickets mascara telefone para leitor e exibe completo para operador', async () => {
    const { app } = montar();

    const rLeitor = await request(app).get('/admin/api/tickets').set('Cookie', cookiePara(1));
    expect(rLeitor.status).toBe(200);
    expect(rLeitor.body.items[0].requesterPhone).toBe('*********0001');
    expect(rLeitor.body.items[1].requesterPhone).toBe('****');

    const rOp = await request(app).get('/admin/api/tickets').set('Cookie', cookiePara(2));
    expect(rOp.status).toBe(200);
    expect(rOp.body.items[0].requesterPhone).toBe('5582911110001');
  });

  it('GET /tickets valida filtros e repassa parâmetros válidos ao repositório', async () => {
    const { app, repo } = montar();

    expect((await request(app).get('/admin/api/tickets?status=invalido').set('Cookie', cookiePara(1))).status).toBe(400);
    expect((await request(app).get('/admin/api/tickets?priority=urgente').set('Cookie', cookiePara(1))).status).toBe(400);
    expect((await request(app).get('/admin/api/tickets?category=OutroTipo').set('Cookie', cookiePara(1))).status).toBe(400);

    const res = await request(app)
      .get('/admin/api/tickets?status=aberto&priority=critica&category=Elétrica&search=305&limit=10&offset=5')
      .set('Cookie', cookiePara(1));
    expect(res.status).toBe(200);
    expect(repo.listTickets).toHaveBeenCalledWith({
      status: 'aberto',
      priority: 'critica',
      category: 'Elétrica',
      search: '305',
      limit: '10',
      offset: '5',
    });
  });

  it('GET /tickets/:id trata id inválido, inexistente e existente', async () => {
    const { app } = montar();
    expect((await request(app).get('/admin/api/tickets/abc').set('Cookie', cookiePara(1))).status).toBe(400);
    expect((await request(app).get('/admin/api/tickets/0').set('Cookie', cookiePara(1))).status).toBe(400);
    expect((await request(app).get('/admin/api/tickets/999').set('Cookie', cookiePara(1))).status).toBe(404);

    const ok = await request(app).get('/admin/api/tickets/17').set('Cookie', cookiePara(1));
    expect(ok.status).toBe(200);
    expect(ok.body.ticket.protocol).toBe('MNT-2026-0017');
  });

  it('PATCH /tickets/:id exige CSRF e perfil operador', async () => {
    const { app } = montar();
    const semCsrf = await request(app).patch('/admin/api/tickets/17').set('Cookie', cookiePara(2)).send({ status: 'concluido' });
    expect(semCsrf.status).toBe(403);

    const leitor = await request(app)
      .patch('/admin/api/tickets/17')
      .set('Cookie', cookiePara(1))
      .set('X-Requested-With', CSRF_HEADER)
      .send({ status: 'concluido' });
    expect(leitor.status).toBe(403);
  });

  it('PATCH /tickets/:id valida campos e devolve 404 se o chamado não existir', async () => {
    const { app } = montar();
    const patch = (id, body) =>
      request(app).patch(`/admin/api/tickets/${id}`).set('Cookie', cookiePara(2)).set('X-Requested-With', CSRF_HEADER).send(body);

    expect((await patch('abc', { status: 'concluido' })).status).toBe(400);
    expect((await patch(17, {})).status).toBe(400);
    expect((await patch(17, { status: 'inexistente' })).status).toBe(400);
    expect((await patch(17, { priority: 'super' })).status).toBe(400);
    expect((await patch(17, { category: 'Fake' })).status).toBe(400);
    expect((await patch(17, { location: 123 })).status).toBe(400);
    expect((await patch(17, { location: '   ' })).status).toBe(400);
    expect((await patch(17, { equipment: 'a'.repeat(201) })).status).toBe(400);
    expect((await patch(999, { status: 'concluido' })).status).toBe(404);
  });

  it('PATCH /tickets/:id atualiza o chamado e registra auditoria sem dados pessoais (LGPD)', async () => {
    const { app, repo, logs } = montar();
    const res = await request(app)
      .patch('/admin/api/tickets/17')
      .set('Cookie', cookiePara(2))
      .set('X-Requested-With', CSRF_HEADER)
      .send({
        status: 'em_andamento',
        priority: 'alta',
        category: 'Elétrica',
        location: '  Corredor 3º andar  ',
        equipment: 'Tomada',
        description: 'Detalhe sigiloso atualizado',
      });

    expect(res.status).toBe(200);
    expect(repo.updateTicket).toHaveBeenCalledWith(17, {
      status: 'em_andamento',
      priority: 'alta',
      category: 'Elétrica',
      location: 'Corredor 3º andar',
      equipment: 'Tomada',
      description: 'Detalhe sigiloso atualizado',
    });
    expect(res.body.ticket.status).toBe('em_andamento');

    const textoLogs = logs.join('');
    expect(textoLogs).toContain('Chamado atualizado pelo painel');
    expect(textoLogs).not.toContain('5582911110001');
    expect(textoLogs).not.toContain('Detalhe sigiloso atualizado');
  });

  it('serve o SPA estático quando index.html existe sem afetar /admin/api', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teela-admin-'));
    dirsParaLimpar.push(tmpDir);
    fs.writeFileSync(path.join(tmpDir, 'index.html'), '<!doctype html><div id="root">Teela</div>');

    const { app } = montar({}, { staticDir: tmpDir });
    const spa = await request(app).get('/admin/chamados');
    expect(spa.status).toBe(200);
    expect(spa.text).toContain('Teela');

    const api404 = await request(app).get('/admin/api/inexistente');
    expect(api404.status).toBe(404);
    expect(api404.body.error.code).toBe('nao_encontrado');
  });
});
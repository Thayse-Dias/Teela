import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import { CATEGORIES, PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS } from '../config/business-rules.js';
import { createAdminAuth } from '../middleware/admin-auth.js';
import { createRateLimiter } from '../utils/rate-limiter.js';

const dadosPublicos = (u) => ({ name: u.name, email: u.email, role: u.role });
const DEFAULT_STATIC_DIR = path.resolve(process.cwd(), 'public', 'admin');

function mascararTelefone(telefone = '') {
  const texto = String(telefone);
  if (texto.length <= 4) return '*'.repeat(texto.length);
  return `${'*'.repeat(Math.max(texto.length - 4, 4))}${texto.slice(-4)}`;
}

function formatarChamado(chamado, role) {
  if (!chamado) return null;
  const podeVerTelefone = role === 'operador' || role === 'admin';
  return {
    ...chamado,
    requesterPhone: podeVerTelefone ? chamado.requesterPhone : mascararTelefone(chamado.requesterPhone),
  };
}

function lerIdPositivo(valor) {
  if (!/^\d+$/.test(String(valor ?? ''))) return null;
  const id = Number.parseInt(valor, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Rotas do painel administrativo: /admin/api/... e frontend em /admin */
export function createAdminRouter({ env, adminRepo, authService, repo = null, logger, staticDir = DEFAULT_STATIC_DIR }) {
  const auth = createAdminAuth({ env, adminRepo, logger });

  // Freio contra tentativas de adivinhar senhas (força bruta)
  const limitePorIp = createRateLimiter({ max: 30, windowSeconds: 900 });
  const limitePorEmail = createRateLimiter({ max: 8, windowSeconds: 900 });

  const api = Router();
  api.use(express.json({ limit: '50kb' }));
  api.use(auth.csrfGuard);

  api.post('/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      return res.status(400).json({ error: { code: 'dados_invalidos', message: 'Informe e-mail e senha.' } });
    }

    if (!limitePorIp.check(req.ip).allowed || !limitePorEmail.check(email.toLowerCase()).allowed) {
      logger.warn({ ip: req.ip }, 'Login bloqueado por excesso de tentativas');
      return res.status(429).json({
        error: { code: 'muitas_tentativas', message: 'Muitas tentativas de acesso. Aguarde 15 minutos e tente de novo.' },
      });
    }

    const usuario = await authService.authenticate(email, password);
    if (!usuario) {
      logger.warn({ ip: req.ip }, 'Tentativa de login recusada');
      // A MESMA mensagem para "e-mail não existe" e "senha errada": não revela quais e-mails são cadastrados
      return res.status(401).json({ error: { code: 'credenciais', message: 'E-mail ou senha incorretos.' } });
    }

    logger.info({ usuario: usuario.id, perfil: usuario.role }, 'Login no painel');
    res.set('Set-Cookie', auth.criarCookieDeSessao(usuario));
    return res.json({ user: dadosPublicos(usuario) });
  });

  api.post('/logout', (_req, res) => {
    res.set('Set-Cookie', auth.apagarCookie());
    res.json({ ok: true });
  });

  api.get('/me', auth.requireSession('leitor'), (req, res) => res.json({ user: dadosPublicos(req.admin) }));

  if (repo) {
    // Resumo + opções oficiais (mantém o frontend sincronizado com business-rules.js)
    api.get('/tickets/summary', auth.requireSession('leitor'), async (_req, res) => {
      const summary = await repo.getTicketSummary();
      return res.json({
        summary,
        options: {
          categories: CATEGORIES,
          priorities: PRIORITIES,
          priorityLabels: PRIORITY_LABELS,
          statuses: STATUSES,
          statusLabels: STATUS_LABELS,
        },
      });
    });

    api.get('/tickets', auth.requireSession('leitor'), async (req, res) => {
      const { status, priority, category, search, limit, offset } = req.query;

      if (status !== undefined && status !== '' && !STATUSES.includes(String(status))) {
        return res.status(400).json({ error: { code: 'status_invalido', message: 'Status inválido.' } });
      }
      if (priority !== undefined && priority !== '' && !PRIORITIES.includes(String(priority))) {
        return res.status(400).json({ error: { code: 'prioridade_invalida', message: 'Prioridade inválida.' } });
      }
      if (category !== undefined && category !== '' && !CATEGORIES.includes(String(category))) {
        return res.status(400).json({ error: { code: 'categoria_invalida', message: 'Categoria inválida.' } });
      }

      const resultado = await repo.listTickets({
        status: status ? String(status) : undefined,
        priority: priority ? String(priority) : undefined,
        category: category ? String(category) : undefined,
        search: typeof search === 'string' ? search.slice(0, 120) : undefined,
        limit,
        offset,
      });

      return res.json({
        ...resultado,
        items: resultado.items.map((c) => formatarChamado(c, req.admin.role)),
      });
    });

    api.get('/tickets/:id', auth.requireSession('leitor'), async (req, res) => {
      const id = lerIdPositivo(req.params.id);
      if (!id) {
        return res.status(400).json({ error: { code: 'id_invalido', message: 'Identificador de chamado inválido.' } });
      }
      const chamado = await repo.getTicketById(id);
      if (!chamado) {
        return res.status(404).json({ error: { code: 'nao_encontrado', message: 'Chamado não encontrado.' } });
      }
      return res.json({ ticket: formatarChamado(chamado, req.admin.role) });
    });

    api.patch('/tickets/:id', auth.requireSession('operador'), async (req, res) => {
      const id = lerIdPositivo(req.params.id);
      if (!id) {
        return res.status(400).json({ error: { code: 'id_invalido', message: 'Identificador de chamado inválido.' } });
      }

      const body = req.body ?? {};
      const dados = {};

      if (body.status !== undefined) {
        if (!STATUSES.includes(body.status)) {
          return res.status(400).json({ error: { code: 'status_invalido', message: 'Status inválido.' } });
        }
        dados.status = body.status;
      }

      if (body.priority !== undefined) {
        if (!PRIORITIES.includes(body.priority)) {
          return res.status(400).json({ error: { code: 'prioridade_invalida', message: 'Prioridade inválida.' } });
        }
        dados.priority = body.priority;
      }

      if (body.category !== undefined) {
        if (!CATEGORIES.includes(body.category)) {
          return res.status(400).json({ error: { code: 'categoria_invalida', message: 'Categoria inválida.' } });
        }
        dados.category = body.category;
      }

      const limitesTexto = { location: 200, equipment: 200, description: 2000 };
      for (const [campo, max] of Object.entries(limitesTexto)) {
        if (body[campo] !== undefined) {
          if (typeof body[campo] !== 'string') {
            return res.status(400).json({ error: { code: 'dados_invalidos', message: `O campo "${campo}" deve ser texto.` } });
          }
          const limpo = body[campo].trim();
          if (!limpo || limpo.length > max) {
            return res.status(400).json({ error: { code: 'dados_invalidos', message: `O campo "${campo}" deve ter entre 1 e ${max} caracteres.` } });
          }
          dados[campo] = limpo;
        }
      }

      if (Object.keys(dados).length === 0) {
        return res.status(400).json({ error: { code: 'dados_invalidos', message: 'Informe ao menos um campo para atualizar.' } });
      }

      const atualizado = await repo.updateTicket(id, dados);
      if (!atualizado) {
        return res.status(404).json({ error: { code: 'nao_encontrado', message: 'Chamado não encontrado.' } });
      }

      logger.info({ usuario: req.admin.id, chamado: atualizado.id, campos: Object.keys(dados) }, 'Chamado atualizado pelo painel');
      return res.json({ ticket: formatarChamado(atualizado, req.admin.role) });
    });
  }

  api.use((_req, res) => res.status(404).json({ error: { code: 'nao_encontrado', message: 'Rota inexistente.' } }));

  const router = Router();
  router.use(auth.securityHeaders);
  router.use('/api', api);

  // Serve o build estático do painel React (public/admin) quando existir
  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    router.use(express.static(staticDir));
    router.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      return res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  return router;
}
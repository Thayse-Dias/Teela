import express, { Router } from 'express';
import { createAdminAuth } from '../middleware/admin-auth.js';
import { createRateLimiter } from '../utils/rate-limiter.js';

const dadosPublicos = (u) => ({ name: u.name, email: u.email, role: u.role });

/** Rotas do painel administrativo: /admin/api/... */
export function createAdminRouter({ env, adminRepo, authService, logger }) {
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

  api.use((_req, res) => res.status(404).json({ error: { code: 'nao_encontrado', message: 'Rota inexistente.' } }));

  const router = Router();
  router.use(auth.securityHeaders);
  router.use('/api', api);
  return router;
}

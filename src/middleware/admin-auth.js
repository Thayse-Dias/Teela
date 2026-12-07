import { parseCookies, serializeCookie } from '../utils/cookies.js';
import { signSession, verifySession } from '../utils/session-token.js';

export const COOKIE_NAME = 'teela_admin';
export const CSRF_HEADER = 'teela-admin';

// Do menor para o maior poder: leitor só consulta, operador atende chamados, admin pode tudo.
const PERFIS = ['leitor', 'operador', 'admin'];
const temPerfil = (perfilDoUsuario, perfilMinimo) => PERFIS.indexOf(perfilDoUsuario) >= PERFIS.indexOf(perfilMinimo);

export function createAdminAuth({ env, adminRepo, logger }) {
  const { sessionSecret, sessionHours, secureCookie } = env.admin;

  /**
   * Cabeçalhos de segurança do painel. A regra principal (CSP) diz ao navegador:
   * "só execute scripts e estilos que venham deste mesmo site", o que bloqueia a maior parte dos ataques de XSS.
   */
  function securityHeaders(_req, res, next) {
    res.set({
      'Content-Security-Policy':
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; " +
        "font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    });
    next();
  }

  /**
   * Proteção contra CSRF (um site malicioso tentando fazer o seu navegador agir no painel sem você saber).
   * Em requisições que alteram dados, exigimos um cabeçalho que só o nosso próprio site consegue enviar.
   */
  function csrfGuard(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('x-requested-with') !== CSRF_HEADER) {
      return res.status(403).json({ error: { code: 'csrf', message: 'Requisição não autorizada.' } });
    }
    const origem = req.get('origin');
    if (origem) {
      let host = null;
      try {
        host = new URL(origem).host;
      } catch {
        /* origem inválida */
      }
      if (host !== req.get('host')) {
        return res.status(403).json({ error: { code: 'csrf', message: 'Origem não autorizada.' } });
      }
    }
    return next();
  }

  /** Exige uma sessão válida (e, opcionalmente, um perfil mínimo). */
  const requireSession = (perfilMinimo = 'leitor') => async (req, res, next) => {
    try {
      const dados = verifySession(parseCookies(req.headers.cookie)[COOKIE_NAME], sessionSecret);
      // A cada requisição conferimos o usuário no banco: se foi desativado, perde o acesso na hora.
      const usuario = dados ? await adminRepo.getById(dados.sub) : null;
      if (!usuario?.active) {
        return res.status(401).json({ error: { code: 'nao_autenticado', message: 'Sessão expirada. Entre novamente.' } });
      }
      if (!temPerfil(usuario.role, perfilMinimo)) {
        logger.warn({ usuario: usuario.id, rota: req.path }, 'Acesso negado por falta de permissão');
        return res.status(403).json({ error: { code: 'sem_permissao', message: 'Seu perfil não permite esta ação.' } });
      }
      req.admin = { id: usuario.id, email: usuario.email, name: usuario.name, role: usuario.role };
      return next();
    } catch (err) {
      return next(err);
    }
  };

  const criarCookieDeSessao = (usuario) => {
    const expiraEm = Date.now() + sessionHours * 3_600_000;
    const token = signSession({ sub: usuario.id, exp: expiraEm }, sessionSecret);
    return serializeCookie(COOKIE_NAME, token, { maxAgeSeconds: sessionHours * 3600, secure: secureCookie });
  };
  const apagarCookie = () => serializeCookie(COOKIE_NAME, '', { maxAgeSeconds: 0, secure: secureCookie });

  return { securityHeaders, csrfGuard, requireSession, criarCookieDeSessao, apagarCookie };
}

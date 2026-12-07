import { verifyPassword, dummyHash } from '../utils/password.js';

/** Confere e-mail e senha de quem tenta entrar no painel. */
export function createAdminAuthService({ adminRepo }) {
  /** @returns o usuário se as credenciais estão certas e a conta está ativa; senão, null */
  async function authenticate(email, senha) {
    const usuario = await adminRepo.getByEmail(String(email ?? '').trim().toLowerCase());

    // Sempre fazemos a conta da senha, exista o usuário ou não (veja dummyHash em password.js)
    const senhaCerta = await verifyPassword(senha ?? '', usuario?.passwordHash ?? (await dummyHash()));

    if (!usuario || !usuario.active || !senhaCerta) return null;
    await adminRepo.touchLogin(usuario.id).catch(() => {}); // registrar o último acesso não pode impedir o login
    return usuario;
  }

  return { authenticate };
}

import { hashPassword } from '../../src/utils/password.js';

export const SENHA_DE_TESTE = 'Senha-Forte-123';
let hashDaSenha;

/** Repositório de usuários do painel em memória, para os testes. */
export function criarAdminRepoEmMemoria() {
  const usuarios = [];
  return {
    usuarios,
    async getByEmail(email) {
      return usuarios.find((u) => u.email === email) ?? null;
    },
    async getById(id) {
      return usuarios.find((u) => u.id === id) ?? null;
    },
    async listActive() {
      return usuarios.filter((u) => u.active);
    },
    async upsert({ email, name, role, passwordHash }) {
      let u = usuarios.find((x) => x.email === email);
      if (u) Object.assign(u, { name, role, passwordHash, active: true });
      else {
        u = { id: usuarios.length + 1, email, name, role, passwordHash, active: true };
        usuarios.push(u);
      }
      return u;
    },
    async touchLogin() {},

    /** Atalho dos testes: cria um usuário com a SENHA_DE_TESTE. */
    async criarUsuario({ email, name = 'Fulano', role = 'operador' }) {
      hashDaSenha ??= await hashPassword(SENHA_DE_TESTE);
      return this.upsert({ email, name, role, passwordHash: hashDaSenha });
    },
  };
}

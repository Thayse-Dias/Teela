/**
 * Repositório dos usuários do painel (quem pode entrar para atender os chamados).
 * Todos os valores entram por parâmetros ($1, $2…): nunca colados no texto SQL.
 */
const paraUsuario = (r) =>
  r && {
    id: Number(r.id),
    email: r.email,
    name: r.name,
    role: r.role,
    passwordHash: r.password_hash,
    active: r.active,
    lastLoginAt: r.last_login_at,
  };

export function createAdminRepository(pool) {
  const query = (texto, parametros) => pool.query(texto, parametros);

  return {
    async getByEmail(email) {
      return paraUsuario((await query('select * from admin_users where email = $1', [email])).rows[0] ?? null);
    },
    async getById(id) {
      return paraUsuario((await query('select * from admin_users where id = $1', [id])).rows[0] ?? null);
    },
    /** Usuários ativos (para escolher o responsável por um chamado). */
    async listActive() {
      return (await query('select * from admin_users where active order by name')).rows.map(paraUsuario);
    },
    /** Cria o usuário ou, se o e-mail já existe, atualiza nome, perfil e senha (e reativa). */
    async upsert({ email, name, role, passwordHash }) {
      const r = await query(
        `insert into admin_users (email, name, role, password_hash) values ($1, $2, $3, $4)
         on conflict (email) do update set name = $2, role = $3, password_hash = $4, active = true
         returning *`,
        [email, name, role, passwordHash],
      );
      return paraUsuario(r.rows[0]);
    },
    async touchLogin(id) {
      await query('update admin_users set last_login_at = now() where id = $1', [id]);
    },
  };
}

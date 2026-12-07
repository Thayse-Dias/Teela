// Cria (ou redefine) um usuário do painel.
// Uso:  npm run admin:create -- ana@empresa.com "Ana Souza" operador
//   perfis: leitor (só consulta) · operador (atende chamados) · admin (tudo)
// A senha é gerada ao acaso e mostrada UMA vez. Para escolher a sua, rode com a variável ADMIN_PASSWORD.
import 'dotenv/config';
import crypto from 'node:crypto';
import { loadEnv } from '../src/config/env.js';
import { createPool } from '../src/config/database.js';
import { createAdminRepository } from '../src/repositories/admin.repository.js';
import { hashPassword, validatePasswordStrength } from '../src/utils/password.js';

const PERFIS = ['leitor', 'operador', 'admin'];
const [email, nome, perfil = 'operador'] = process.argv.slice(2);

if (!email?.includes('@') || !nome || !PERFIS.includes(perfil)) {
  console.error(`Uso: npm run admin:create -- <email> "<Nome>" <${PERFIS.join('|')}>`);
  process.exit(1);
}

const gerada = !process.env.ADMIN_PASSWORD;
const senha = process.env.ADMIN_PASSWORD ?? crypto.randomBytes(12).toString('base64url');
const problema = validatePasswordStrength(senha);
if (problema) {
  console.error(`✖ ${problema}`);
  process.exit(1);
}

const pool = createPool(loadEnv());
try {
  const usuario = await createAdminRepository(pool).upsert({
    email: email.toLowerCase(),
    name: nome,
    role: perfil,
    passwordHash: await hashPassword(senha),
  });
  console.log(`✔ Usuário ${usuario.email} (${usuario.role}) salvo.`);
  if (gerada) console.log(`  Senha temporária (anote agora; não será mostrada de novo): ${senha}`);
} catch (erro) {
  console.error('✖ Não consegui salvar o usuário:', erro.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}

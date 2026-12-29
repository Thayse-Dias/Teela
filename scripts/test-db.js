// Uso: npm run db:test
// Só confere se o Teela consegue falar com o banco. Não altera nada.
import 'dotenv/config';
import { loadEnv } from '../src/config/env.js';
import { createPool } from '../src/config/database.js';

const env = loadEnv();
const pool = createPool(env);

try {
  const r = await pool.query('select now() as agora, current_database() as banco, version() as versao');
  console.log('✔ Conexão com o banco funcionando!');
  console.log('  Banco:', r.rows[0].banco);
  console.log('  Hora do servidor:', r.rows[0].agora.toISOString());
  console.log('  Versão:', r.rows[0].versao.split(',')[0]);
} catch (erro) {
  console.error('✖ Não consegui conectar ao banco.');
  console.error('  Motivo:', erro.code ?? '', erro.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
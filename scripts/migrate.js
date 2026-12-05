// Uso: npm run db:migrate
// Cria (ou atualiza) as tabelas do Teela a partir do arquivo db/schema.sql.
// É seguro rodar mais de uma vez.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { loadEnv } from '../src/config/env.js';
import { createPool } from '../src/config/database.js';

const env = loadEnv();
const pool = createPool(env);

try {
  const sql = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);

  const r = await pool.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
  );
  console.log('✔ Estrutura do banco aplicada com sucesso!');
  console.log('  Tabelas existentes:');
  for (const linha of r.rows) console.log('   -', linha.table_name);
} catch (erro) {
  console.error('✖ Falha ao criar as tabelas.');
  console.error('  Motivo:', erro.code ?? '', erro.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
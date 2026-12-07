// Uso: npm run db:migrate
// Cria (ou atualiza) as tabelas do Teela a partir dos arquivos SQL da pasta db/.
// É seguro rodar mais de uma vez.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { loadEnv } from '../src/config/env.js';
import { createPool } from '../src/config/database.js';

// A ordem importa: primeiro a base, depois o painel e a confirmação
const ARQUIVOS = ['schema.sql', 'schema-painel.sql', 'schema-confirmacao.sql'];

const env = loadEnv();
const pool = createPool(env);

try {
  for (const arquivo of ARQUIVOS) {
    const sql = await readFile(new URL(`../db/${arquivo}`, import.meta.url), 'utf8');
    await pool.query(sql);
    console.log(`✔ ${arquivo} aplicado`);
  }

  const r = await pool.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
  );
  console.log('\n  Tabelas existentes:');
  for (const linha of r.rows) console.log('   -', linha.table_name);
} catch (erro) {
  console.error('✖ Falha ao criar as tabelas.');
  console.error('  Motivo:', erro.code ?? '', erro.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}

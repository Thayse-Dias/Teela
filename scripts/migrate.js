// Uso: npm run db:migrate
<<<<<<< HEAD
// Cria (ou atualiza) as tabelas do Teela a partir dos arquivos SQL da pasta db/.
=======
// Cria (ou atualiza) as tabelas do Teela a partir do arquivo db/schema.sql.
>>>>>>> origin/main
// É seguro rodar mais de uma vez.
import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { loadEnv } from '../src/config/env.js';
import { createPool } from '../src/config/database.js';

<<<<<<< HEAD
// A ordem importa: primeiro a base, depois o painel
const ARQUIVOS = ['schema.sql', 'schema-painel.sql'];

=======
>>>>>>> origin/main
const env = loadEnv();
const pool = createPool(env);

try {
<<<<<<< HEAD
  for (const arquivo of ARQUIVOS) {
    const sql = await readFile(new URL(`../db/${arquivo}`, import.meta.url), 'utf8');
    await pool.query(sql);
    console.log(`✔ ${arquivo} aplicado`);
  }
=======
  const sql = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
>>>>>>> origin/main

  const r = await pool.query(
    "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
  );
<<<<<<< HEAD
  console.log('\n  Tabelas existentes:');
=======
  console.log('✔ Estrutura do banco aplicada com sucesso!');
  console.log('  Tabelas existentes:');
>>>>>>> origin/main
  for (const linha of r.rows) console.log('   -', linha.table_name);
} catch (erro) {
  console.error('✖ Falha ao criar as tabelas.');
  console.error('  Motivo:', erro.code ?? '', erro.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
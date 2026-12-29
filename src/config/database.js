import fs from 'node:fs';
import pg from 'pg';

/**
 * Decide como a conexão com o banco é protegida (SSL/TLS).
 *  - sem SSL: conexão simples (só para um banco no seu próprio computador);
 *  - SSL + certificado do provedor (DATABASE_SSL_CA_PATH): conexão criptografada E o certificado é conferido
 *    (a forma segura, que impede alguém de se passar pelo banco);
 *  - SSL sem certificado: criptografada, mas SEM conferir quem está do outro lado (aceitável só para começar).
 */
export function buildSslConfig(env, lerArquivo = (caminho) => fs.readFileSync(caminho, 'utf8')) {
  if (!env.database.ssl) return undefined;
  if (env.database.sslCaPath) return { ca: lerArquivo(env.database.sslCaPath), rejectUnauthorized: true };
  return { rejectUnauthorized: false };
}

/**
 * Cria o "pool" de conexões com o PostgreSQL.
 * Pool = um grupo de conexões reaproveitadas. Abrir uma conexão a cada consulta seria lento.
 */
export function createPool(env, { logger } = {}) {
  const pool = new pg.Pool({
    connectionString: env.database.url,
    ssl: buildSslConfig(env),
    max: 10, // no máximo 10 conexões ao mesmo tempo
    connectionTimeoutMillis: 8000, // desiste se não conectar em 8 segundos
  });

  // IMPORTANTE: se o banco derrubar uma conexão que está parada (reinício do Supabase, rede instável),
  // o pool emite um evento "error". Sem alguém escutando, o Node trata isso como erro fatal e DERRUBA o programa.
  // Aqui apenas registramos: o pool descarta a conexão ruim e abre outra sozinho na próxima consulta.
  pool.on('error', (err) => {
    if (logger) logger.error({ err }, 'Conexão ociosa com o banco foi derrubada (o pool vai reconectar sozinho)');
    else console.error('Conexão ociosa com o banco foi derrubada:', err.message);
  });

  return pool;
}

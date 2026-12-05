import pg from 'pg';

/**
 * Cria o "pool" de conexões com o PostgreSQL.
 * Pool = um grupo de conexões reaproveitadas. Abrir uma conexão a cada consulta seria lento.
 */
export function createPool(env) {
  return new pg.Pool({
    connectionString: env.database.url,
    // rejectUnauthorized:false aceita o certificado do Supabase sem conferir a cadeia.
    // É o jeito mais simples de começar; em produção, o ideal é informar o certificado (CA) do provedor.
    ssl: env.database.ssl ? { rejectUnauthorized: false } : undefined,
    max: 10, // no máximo 10 conexões ao mesmo tempo
    connectionTimeoutMillis: 8000, // desiste se não conectar em 8 segundos
  });
}
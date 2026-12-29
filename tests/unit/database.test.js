import { describe, it, expect, vi } from 'vitest';
import { buildSslConfig, createPool } from '../../src/config/database.js';

const envCom = (banco = {}) => ({ database: { url: 'postgres://u:p@localhost:5432/teste', ssl: false, sslCaPath: null, ...banco } });

describe('buildSslConfig: como a conexão com o banco é protegida', () => {
  it('sem SSL (banco no próprio computador): conexão simples', () => {
    expect(buildSslConfig(envCom())).toBeUndefined();
  });

  it('SSL sem certificado: criptografa, mas não confere quem está do outro lado', () => {
    expect(buildSslConfig(envCom({ ssl: true }))).toEqual({ rejectUnauthorized: false });
  });

  it('SSL com certificado do provedor: criptografa E confere a identidade do banco', () => {
    const lerArquivo = vi.fn(() => '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----');
    const ssl = buildSslConfig(envCom({ ssl: true, sslCaPath: './certs/ca.crt' }), lerArquivo);
    expect(lerArquivo).toHaveBeenCalledWith('./certs/ca.crt');
    expect(ssl).toMatchObject({ rejectUnauthorized: true });
    expect(ssl.ca).toContain('BEGIN CERTIFICATE');
  });

  it('o certificado só é lido se SSL estiver ligado', () => {
    const lerArquivo = vi.fn();
    expect(buildSslConfig(envCom({ ssl: false, sslCaPath: './certs/ca.crt' }), lerArquivo)).toBeUndefined();
    expect(lerArquivo).not.toHaveBeenCalled();
  });
});

describe('createPool', () => {
  it('usa os limites combinados: até 10 conexões e desiste de conectar em 8 segundos', async () => {
    const pool = createPool(envCom());
    expect(pool.options.max).toBe(10);
    expect(pool.options.connectionTimeoutMillis).toBe(8000);
    await pool.end();
  });

  it('uma conexão ociosa derrubada pelo banco NÃO derruba o programa: o erro é registrado', async () => {
    const logger = { error: vi.fn() };
    const pool = createPool(envCom(), { logger });
    expect(pool.listenerCount('error')).toBeGreaterThan(0);

    const erro = new Error('terminating connection due to administrator command');
    expect(() => pool.emit('error', erro)).not.toThrow();
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls[0][0]).toEqual({ err: erro });
    await pool.end();
  });

  it('sem logger (scripts), o erro vai para o console, também sem derrubar nada', async () => {
    const espiao = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pool = createPool(envCom());
    expect(() => pool.emit('error', new Error('queda'))).not.toThrow();
    expect(espiao.mock.calls.flat().join(' ')).toContain('queda');
    espiao.mockRestore();
    await pool.end();
  });
});

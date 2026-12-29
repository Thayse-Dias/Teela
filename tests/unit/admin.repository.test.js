import { describe, it, expect } from 'vitest';
import { createAdminRepository } from '../../src/repositories/admin.repository.js';

function poolFalso(...respostas) {
  const chamadas = [];
  return {
    chamadas,
    query: async (texto, parametros) => {
      chamadas.push({ texto: texto.replace(/\s+/g, ' ').trim(), parametros });
      const r = respostas.shift() ?? { rows: [], rowCount: 0 };
      if (r instanceof Error) throw r;
      return r;
    },
  };
}
const linhas = (...rows) => ({ rows, rowCount: rows.length });

const USUARIO = { id: '3', email: 'ana@x.com', name: 'Ana', role: 'operador', password_hash: 'scrypt$x', active: true, last_login_at: null };

describe('createAdminRepository', () => {
  it('getByEmail traduz a linha e NÃO inventa usuário quando não existe', async () => {
    const pool = poolFalso(linhas(USUARIO), linhas());
    const repo = createAdminRepository(pool);
    expect(await repo.getByEmail('ana@x.com')).toEqual({
      id: 3, email: 'ana@x.com', name: 'Ana', role: 'operador', passwordHash: 'scrypt$x', active: true, lastLoginAt: null,
    });
    expect(pool.chamadas[0].parametros).toEqual(['ana@x.com']);
    expect(await repo.getByEmail('ninguem@x.com')).toBeNull();
  });

  it('getById busca pelo número do usuário', async () => {
    const pool = poolFalso(linhas(USUARIO));
    expect((await createAdminRepository(pool).getById(3)).email).toBe('ana@x.com');
    expect(pool.chamadas[0].parametros).toEqual([3]);
  });

  it('listActive devolve só os ativos, já traduzidos', async () => {
    const pool = poolFalso(linhas(USUARIO, { ...USUARIO, id: '4', email: 'leo@x.com', name: 'Leo' }));
    const lista = await createAdminRepository(pool).listActive();
    expect(pool.chamadas[0].texto).toMatch(/where active/);
    expect(lista.map((u) => u.email)).toEqual(['ana@x.com', 'leo@x.com']);
  });

  it('upsert cria ou atualiza (e reativa) enviando e-mail, nome, perfil e HASH da senha', async () => {
    const pool = poolFalso(linhas(USUARIO));
    const usuario = await createAdminRepository(pool).upsert({ email: 'ana@x.com', name: 'Ana', role: 'operador', passwordHash: 'scrypt$x' });
    expect(pool.chamadas[0].parametros).toEqual(['ana@x.com', 'Ana', 'operador', 'scrypt$x']);
    expect(pool.chamadas[0].texto).toMatch(/on conflict \(email\) do update/);
    expect(pool.chamadas[0].texto).toMatch(/active = true/);
    expect(usuario.id).toBe(3);
  });

  it('touchLogin registra o último acesso do usuário indicado', async () => {
    const pool = poolFalso();
    await createAdminRepository(pool).touchLogin(3);
    expect(pool.chamadas[0].parametros).toEqual([3]);
    expect(pool.chamadas[0].texto).toMatch(/set last_login_at = now\(\)/);
  });

  it('erros do banco sobem (o login responde com falha, nunca com sucesso)', async () => {
    await expect(createAdminRepository(poolFalso(new Error('banco fora'))).getByEmail('a@x.com')).rejects.toThrow('banco fora');
  });
});

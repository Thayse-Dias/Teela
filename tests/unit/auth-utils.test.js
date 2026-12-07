import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, validatePasswordStrength } from '../../src/utils/password.js';
import { signSession, verifySession } from '../../src/utils/session-token.js';
import { parseCookies, serializeCookie } from '../../src/utils/cookies.js';

describe('senhas (hash com scrypt)', () => {
  it('o hash não contém a senha, e dois hashes da mesma senha são diferentes', async () => {
    const a = await hashPassword('Senha-Forte-123');
    const b = await hashPassword('Senha-Forte-123');
    expect(a).not.toBe(b);
    expect(a).not.toContain('Senha-Forte-123');
  });

  it('confere a senha certa e recusa a errada (inclusive trocando maiúsculas)', async () => {
    const hash = await hashPassword('Senha-Forte-123');
    expect(await verifyPassword('Senha-Forte-123', hash)).toBe(true);
    expect(await verifyPassword('senha-forte-123', hash)).toBe(false);
  });

  it('um hash estragado ou ausente nunca dá erro: apenas recusa', async () => {
    for (const ruim of [undefined, '', 'abc', 'scrypt$1$2', 'bcrypt$a$b$c$d$e']) {
      expect(await verifyPassword('x', ruim)).toBe(false);
    }
  });

  it('exige senha com tamanho e variedade mínimos', () => {
    expect(validatePasswordStrength('curta')).toMatch(/10 caracteres/);
    expect(validatePasswordStrength('aaaaaaaaaaaa')).toMatch(/previsível/);
    expect(validatePasswordStrength('Senha-Forte-123')).toBeNull();
  });
});

describe('crachá de sessão assinado', () => {
  const segredo = 'x'.repeat(40);

  it('aceita um crachá íntegro e dentro do prazo', () => {
    const token = signSession({ sub: 7, exp: Date.now() + 60_000 }, segredo);
    expect(verifySession(token, segredo)?.sub).toBe(7);
  });

  it('recusa crachá vencido', () => {
    expect(verifySession(signSession({ sub: 7, exp: Date.now() - 1 }, segredo), segredo)).toBeNull();
  });

  it('recusa crachá adulterado (trocar o número do usuário invalida a assinatura)', () => {
    const token = signSession({ sub: 7, exp: Date.now() + 60_000 }, segredo);
    const [, assinatura] = token.split('.');
    const falso = `${Buffer.from(JSON.stringify({ sub: 1, exp: Date.now() + 60_000 })).toString('base64url')}.${assinatura}`;
    expect(verifySession(falso, segredo)).toBeNull();
  });

  it('recusa crachá feito com outro segredo e textos sem formato', () => {
    const token = signSession({ sub: 7, exp: Date.now() + 60_000 }, segredo);
    expect(verifySession(token, 'y'.repeat(40))).toBeNull();
    for (const ruim of [undefined, '', 'a', 'a.b.c', 'a.']) expect(verifySession(ruim, segredo)).toBeNull();
  });
});

describe('cookies', () => {
  it('lê o cabeçalho do navegador', () => {
    expect(parseCookies('a=1; teela_admin=abc%20d; x=')).toMatchObject({ a: '1', teela_admin: 'abc d' });
  });

  it('o cookie de sessão nasce com as proteções HttpOnly, SameSite=Strict e Secure', () => {
    const cookie = serializeCookie('n', 'v', { maxAgeSeconds: 60, secure: true });
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/Path=\/admin/);
  });
});

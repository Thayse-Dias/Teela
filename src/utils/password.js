import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const N = 16384; // custo do cálculo: quanto maior, mais difícil de quebrar por tentativa e erro
const R = 8;
const P = 1;
const TAMANHO = 64;

/**
 * Transforma a senha em um "hash": um código embaralhado que NÃO pode ser desfeito.
 * No banco guardamos só o hash, nunca a senha. Se o banco vazar, as senhas continuam protegidas.
 * Formato: scrypt$N$r$p$salt$hash (o "salt" é um tempero aleatório: duas senhas iguais geram hashes diferentes).
 */
export async function hashPassword(senha) {
  const salt = crypto.randomBytes(16);
  const chave = await scrypt(senha, salt, TAMANHO, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${chave.toString('base64')}`;
}

/** A senha digitada corresponde ao hash guardado? */
export async function verifyPassword(senha, hashGuardado) {
  try {
    const [esquema, n, r, p, saltB64, hashB64] = String(hashGuardado).split('$');
    if (esquema !== 'scrypt' || !hashB64) return false;
    const esperado = Buffer.from(hashB64, 'base64');
    const chave = await scrypt(String(senha), Buffer.from(saltB64, 'base64'), esperado.length, { N: +n, r: +r, p: +p });
    return chave.length === esperado.length && crypto.timingSafeEqual(chave, esperado);
  } catch {
    return false;
  }
}

let hashFalso;
/**
 * Um hash descartável. Quando o e-mail não existe, conferimos a senha contra ele mesmo assim:
 * assim a resposta demora o mesmo tempo, e ninguém descobre quais e-mails existem medindo o tempo.
 */
export async function dummyHash() {
  hashFalso ??= await hashPassword(crypto.randomBytes(12).toString('hex'));
  return hashFalso;
}

/** @returns {string|null} a mensagem de erro, ou null se a senha é aceitável */
export function validatePasswordStrength(senha) {
  const s = String(senha ?? '');
  if (s.length < 10) return 'A senha deve ter ao menos 10 caracteres.';
  if (new Set(s).size < 5) return 'A senha é previsível demais; use caracteres variados.';
  return null;
}

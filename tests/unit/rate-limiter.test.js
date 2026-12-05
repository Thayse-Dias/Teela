import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../../src/utils/rate-limiter.js';

describe('createRateLimiter', () => {
  it('bloqueia depois do limite e avisa só uma vez', () => {
    let agora = 0;
    const limiter = createRateLimiter({ max: 2, windowSeconds: 10, now: () => agora });

    expect(limiter.check('ana').allowed).toBe(true);
    expect(limiter.check('ana').allowed).toBe(true);
    expect(limiter.check('ana')).toEqual({ allowed: false, shouldNotify: true }); // 1ª vez bloqueada: avisa
    expect(limiter.check('ana')).toEqual({ allowed: false, shouldNotify: false }); // depois: silêncio
  });

  it('cada pessoa tem o seu próprio limite', () => {
    const limiter = createRateLimiter({ max: 1, windowSeconds: 10 });
    expect(limiter.check('ana').allowed).toBe(true);
    expect(limiter.check('ana').allowed).toBe(false);
    expect(limiter.check('bruno').allowed).toBe(true);
  });

  it('libera de novo quando a janela de tempo passa', () => {
    let agora = 0;
    const limiter = createRateLimiter({ max: 1, windowSeconds: 10, now: () => agora });
    limiter.check('ana');
    expect(limiter.check('ana').allowed).toBe(false);
    agora = 11_000;
    expect(limiter.check('ana').allowed).toBe(true);
  });
});
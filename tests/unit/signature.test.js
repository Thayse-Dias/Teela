import { describe, it, expect } from 'vitest';
import { computeSignature, isValidSignature } from '../../src/utils/signature.js';

const segredo = 'meu-segredo';
const corpo = Buffer.from('{"a":1}');

describe('assinatura da Meta', () => {
  it('aceita assinatura válida', () => {
    expect(isValidSignature(corpo, computeSignature(corpo, segredo), segredo)).toBe(true);
  });

  it('rejeita assinatura feita com outro segredo', () => {
    expect(isValidSignature(corpo, computeSignature(corpo, 'outro'), segredo)).toBe(false);
  });

  it('rejeita se o conteúdo foi alterado', () => {
    const assinatura = computeSignature(corpo, segredo);
    expect(isValidSignature(Buffer.from('{"a":2}'), assinatura, segredo)).toBe(false);
  });

  it('rejeita cabeçalho ausente, vazio ou com tamanho errado, sem dar erro', () => {
    expect(isValidSignature(corpo, undefined, segredo)).toBe(false);
    expect(isValidSignature(corpo, '', segredo)).toBe(false);
    expect(isValidSignature(corpo, 'sha256=abc', segredo)).toBe(false);
  });

  it('rejeita se o corpo não for Buffer ou se não houver segredo', () => {
    expect(isValidSignature('texto', computeSignature(corpo, segredo), segredo)).toBe(false);
    expect(isValidSignature(corpo, computeSignature(corpo, segredo), '')).toBe(false);
  });
});
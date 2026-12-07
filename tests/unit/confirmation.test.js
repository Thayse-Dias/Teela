import { describe, it, expect } from 'vitest';
import { isConfirmation, isRejection } from '../../src/utils/confirmation.js';

describe('isConfirmation: a pessoa disse "sim"', () => {
  it.each([
    'Sim!', 'sim', 'SIM', 'Sim, está correto.', 'isso mesmo', 'Isso!', 'correto', 'certo', 'ok', 'Ok.', 'pode abrir',
    'Pode registrar', 'confirmo', 'está certo', 'esta correto', 'positivo', 'beleza', 'sim, pode abrir, obrigada!',
    'sim por favor', '👍', '✅', '👍👍',
  ])('"%s" confirma', (texto) => {
    expect(isConfirmation(texto)).toBe(true);
  });

  it.each([
    'não', 'sim, mas é no quarto 306', 'sim só que o equipamento é o frigobar', 'o quarto é 306', 'talvez',
    'sim e também a luz está queimada', '', null, undefined, 'ok vou ver',
  ])('"%s" NÃO confirma (tem correção ou outro assunto)', (texto) => {
    expect(isConfirmation(texto)).toBe(false);
  });
});

describe('isRejection: a pessoa disse "não" sem dizer o que corrigir', () => {
  it.each(['não', 'Não!', 'nao', 'n', 'errado', 'está errado', 'cancelar', 'deixa pra lá'])('"%s" recusa', (texto) => {
    expect(isRejection(texto)).toBe(true);
  });

  it.each(['não, é no quarto 306', 'sim', 'o equipamento é outro', ''])('"%s" não é uma recusa simples', (texto) => {
    expect(isRejection(texto)).toBe(false);
  });
});

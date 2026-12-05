import { describe, it, expect } from 'vitest';
import { normalize, containsPhrase, matchesKeyword, truncate } from '../../src/utils/text.js';

describe('normalize', () => {
  it('tira acentos, deixa minúsculo e arruma espaços', () => {
    expect(normalize('  AÇÃO   Elétrica ')).toBe('acao eletrica');
  });
  it('trata hífen como espaço: "ar-condicionado" vira "ar condicionado"', () => {
    expect(normalize('Ar-Condicionado')).toBe('ar condicionado');
  });
  it('aceita valores vazios sem dar erro', () => {
    expect(normalize(null)).toBe('');
    expect(normalize(undefined)).toBe('');
  });
});

describe('containsPhrase', () => {
  it('acha a expressão no começo de uma palavra', () => {
    expect(containsPhrase('tem fogo aqui', 'fogo')).toBe(true);
  });
  it('não confunde "fogo" com "fogao"', () => {
    expect(containsPhrase('o fogao quebrou', 'fogo')).toBe(false);
  });
  it('funciona com expressões de várias palavras e hífen', () => {
    expect(containsPhrase('houve curto-circuito na sala', 'curto-circuito')).toBe(true);
    expect(containsPhrase('sinto cheiro de gas', 'cheiro de gas')).toBe(true);
  });
});

describe('matchesKeyword', () => {
  it('a palavra-chave pode ter acento: "não abre" encontra "nao abre"', () => {
    expect(matchesKeyword(normalize('a porta não abre'), 'porta não abre')).toBe(true);
  });
  it('"curto-circuito" e "curto circuito" são a mesma coisa', () => {
    expect(matchesKeyword(normalize('houve curto circuito'), 'curto-circuito')).toBe(true);
  });
  it('com "+", todas as partes precisam aparecer, em qualquer ordem e distância', () => {
    const texto = normalize('A porta da sala 3 não abre de jeito nenhum');
    expect(matchesKeyword(texto, 'porta + não abre')).toBe(true);
    expect(matchesKeyword(texto, 'não abre + porta')).toBe(true);
  });
  it('com "+", se faltar uma parte, não encontra', () => {
    expect(matchesKeyword(normalize('a janela da sala não abre'), 'porta + não abre')).toBe(false);
  });
  it('uma raiz cobre as variações: "quebrad" encontra quebrada e quebrado', () => {
    expect(matchesKeyword(normalize('porta quebrada'), 'porta + quebrad')).toBe(true);
    expect(matchesKeyword(normalize('porta quebrado'), 'porta + quebrad')).toBe(true);
  });
});

describe('truncate', () => {
  it('corta textos longos com reticências', () => {
    expect(truncate('abcdefghij', 5)).toBe('abcd…');
  });
  it('não mexe em textos curtos', () => {
    expect(truncate('abc', 5)).toBe('abc');
  });
});
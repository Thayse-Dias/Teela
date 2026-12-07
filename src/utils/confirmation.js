import { normalize } from './text.js';

// Respostas curtas que significam "sim, está correto". A mensagem INTEIRA precisa ser uma delas:
// "sim" confirma, mas "sim, só que é no quarto 306" NÃO confirma (tem uma correção no meio).
const CONFIRMACOES = new Set([
  'sim', 's', 'isso', 'isso mesmo', 'correto', 'certo', 'ok', 'okay', 'pode', 'pode sim', 'pode abrir',
  'pode registrar', 'pode confirmar', 'confirmo', 'confirmado', 'esta correto', 'esta certo', 'positivo',
  'claro', 'com certeza', 'exato', 'perfeito', 'beleza', 'blz', 'fechado', 'sim pode', 'sim pode abrir',
  'sim correto', 'sim esta correto', 'sim esta certo', 'sim isso mesmo',
]);

const NEGACOES = new Set([
  'nao', 'n', 'errado', 'incorreto', 'esta errado', 'nao esta correto', 'nao esta certo', 'nao pode',
  'cancela', 'cancelar', 'deixa pra la', 'esquece',
]);

const SO_EMOJI_DE_SIM = /^(?:\u{1F44D}|\u2705|\u{1F44C})+$/u; // 👍 ✅ 👌

/** Tira acentos, pontuação e palavras de cortesia no final: "SIM, pode abrir, obrigada!" -> "sim pode abrir" */
function limpar(texto) {
  return normalize(texto)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/ (por favor|obrigado|obrigada|valeu|vlw)$/, '');
}

/** A pessoa confirmou os dados mostrados? */
export function isConfirmation(texto) {
  if (SO_EMOJI_DE_SIM.test(String(texto ?? '').replace(/[\s\uFE0F]/g, ''))) return true;
  return CONFIRMACOES.has(limpar(texto));
}

/** A pessoa disse que os dados estão errados (sem dizer o que corrigir)? */
export function isRejection(texto) {
  return NEGACOES.has(limpar(texto));
}

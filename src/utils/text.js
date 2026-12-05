/** Minúsculas, sem acentos, sem hífens e com espaços arrumados: "  AÇÃO Ar-Condicionado " -> "acao ar condicionado" */
export function normalize(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove os acentos
    .toLowerCase()
    .replace(/-/g, ' ') // "ar-condicionado" passa a ser igual a "ar condicionado"
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A expressão aparece no texto (já normalizado) começando numa palavra?
 * "fogo" é encontrado em "tem fogo aqui", mas NÃO em "fogao quebrou".
 */
export function containsPhrase(textoNormalizado, expressao) {
  const escapada = expressao.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escapada}`).test(textoNormalizado);
}

/**
 * Confere uma palavra-chave das regras.
 *  - A palavra-chave também é normalizada, então pode ser escrita com acento ("não abre").
 *  - Com "+", TODAS as partes precisam aparecer, em qualquer ordem e distância:
 *    "porta + nao abre" encontra "a porta da sala 3 nao abre".
 */
export function matchesKeyword(textoNormalizado, palavraChave) {
  return normalize(palavraChave)
    .split('+')
    .map((parte) => parte.trim())
    .filter(Boolean)
    .every((parte) => containsPhrase(textoNormalizado, parte));
}

/** Corta o texto num tamanho máximo, marcando com reticências. */
export function truncate(texto, maximo) {
  const s = String(texto ?? '');
  return s.length > maximo ? `${s.slice(0, maximo - 1)}…` : s;
}
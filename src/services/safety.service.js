import { EMERGENCY_RULES } from '../config/business-rules.js';
import { normalize, matchesKeyword } from '../utils/text.js';

/**
 * CAMADA 1: detecção de emergência por palavras-chave (sem IA).
 * Devolve null se não há emergência, ou { type, category } se há.
 */
export function detectEmergency(texto, regras = EMERGENCY_RULES) {
  const n = normalize(texto);
  if (!n) return null;

  for (const regra of regras) {
    if (regra.keywords.some((palavra) => matchesKeyword(n, palavra))) {
      return { type: regra.type, category: regra.category };
    }
  }
  return null;
}

const ORIENTACAO_COMUM =
  'Se houver fogo, fumaça intensa ou alguém ferido, ligue agora para o *Corpo de Bombeiros (193)* ou *SAMU (192)*. ' +
  'Não tente consertar nem mexer em fios, quadros ou equipamentos.';

const MENSAGENS = {
  eletrico: `⚠️ *Situação de risco elétrico.*\nAfaste-se do local e afaste outras pessoas. Não toque em fios, tomadas ou quadros e não use água. ${ORIENTACAO_COMUM}`,
  fogo: `⚠️ *Possível incêndio.*\nSaia do local imediatamente e leve outras pessoas com você. Não use elevador. ${ORIENTACAO_COMUM}`,
  gas: `⚠️ *Possível vazamento de gás.*\nAfaste-se do local. Não acione interruptores, não use chamas nem aparelhos elétricos. Se for seguro, deixe o ambiente ventilado ao sair. ${ORIENTACAO_COMUM}`,
  vida: `⚠️ *Situação com risco à vida.*\nAfaste-se de qualquer perigo imediato e acione os serviços de emergência agora. ${ORIENTACAO_COMUM}`,
};

/** A mensagem de segurança enviada à pessoa (texto fixo, escrito por nós, nunca pela IA). */
export function buildSafetyMessage(tipo) {
  return MENSAGENS[tipo] ?? MENSAGENS.vida;
}
import OpenAI from 'openai';

/**
 * Cria o "cliente" da OpenAI: o objeto que sabe conversar com a IA.
 * timeout: desiste se a OpenAI não responder em 30 segundos.
 * maxRetries: se a OpenAI der um erro passageiro, tenta de novo até 2 vezes.
 */
export function createOpenAIClient(env) {
  return new OpenAI({ apiKey: env.openai.apiKey, timeout: 30_000, maxRetries: 2 });
}
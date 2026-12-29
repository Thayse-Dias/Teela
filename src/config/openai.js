
import OpenAI from 'openai';

/**
 * Cria o cliente de IA.
 *
 * Permite utilizar a OpenAI ou provedores compatíveis,
 * como a Groq, por meio do SDK oficial da OpenAI.
 *
 * @param {object} env - Configurações do provedor de IA.
 * @returns {OpenAI} Cliente configurado.
 */
export function createOpenAIClient(env) {
  if (!env?.openai?.apiKey) {
    throw new Error('Chave da API de IA não configurada.');
  }

  const configuration = {
    apiKey: env.openai.apiKey,
  };

  if (env.openai.baseURL) {
    configuration.baseURL = env.openai.baseURL;
  }

  return new OpenAI(configuration);
}

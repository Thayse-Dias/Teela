/**
 * OpenAI FALSA para os testes: em vez de chamar a internet, devolve respostas combinadas de antemão ("roteiro").
 * Assim os testes são rápidos, gratuitos e sempre dão o mesmo resultado.
 */

/** A IA responde com um texto. */
export const dizer = (texto) => ({
  output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: texto }] }],
  output_text: texto,
});

/** A IA pede para executar uma ferramenta. */
export const pedirFerramenta = (nome, argumentos, id = 'call_1') => ({
  output: [{ type: 'function_call', call_id: id, name: nome, arguments: JSON.stringify(argumentos) }],
  output_text: '',
});

/** Cria o cliente falso. `requests` guarda tudo o que o Teela enviou, para conferirmos. */
export function criarOpenAIFalsa(roteiro) {
  const requests = [];
  const fila = [...roteiro];
  return {
    requests,
    responses: {
      create: async (parametros) => {
        requests.push(structuredClone(parametros));
        const proxima = fila.shift();
        if (!proxima) throw new Error('o roteiro da IA falsa acabou');
        if (proxima instanceof Error) throw proxima; // simula a OpenAI fora do ar
        return proxima;
      },
    },
  };
}
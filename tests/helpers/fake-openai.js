
/**
 * Cliente falso compatível com Chat Completions.
 * Não chama a internet: devolve as respostas definidas no roteiro.
 */

/** A IA responde com texto. */
export const dizer = (texto) => ({
  choices: [
    {
      message: {
        role: 'assistant',
        content: texto,
        tool_calls: [],
      },
    },
  ],
});

/** A IA solicita a execução de uma ferramenta. */
export const pedirFerramenta = (nome, argumentos, id = 'call_1') => ({
  choices: [
    {
      message: {
        role: 'assistant',
        content: null,
        tool_calls: [
          {
            id,
            type: 'function',
            function: {
              name: nome,
              arguments: JSON.stringify(argumentos),
            },
          },
        ],
      },
    },
  ],
});

/** Cria um cliente falso e registra todas as chamadas feitas pelo serviço. */
export function criarOpenAIFalsa(roteiro) {
  const requests = [];
  const fila = [...roteiro];

  return {
    requests,
    chat: {
      completions: {
        create: async (parametros) => {
          requests.push(structuredClone(parametros));

          const proxima = fila.shift();

          if (!proxima) {
            throw new Error('o roteiro da IA falsa acabou');
          }

          if (proxima instanceof Error) {
            throw proxima;
          }

          return proxima;
        },
      },
    },
  };
}

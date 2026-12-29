
// Uso: npm run ai:test
// Testa a chave e o modelo da Groq.

import 'dotenv/config';
import { createOpenAIClient } from '../src/config/openai.js';

const apiKey = process.env.GROQ_API_KEY;
const model = process.env.GROQ_MODEL ?? 'openai/gpt-oss-120b';

if (!apiKey) {
  console.error('✖ Variável GROQ_API_KEY não encontrada no ambiente.');
  process.exit(1);
}

const env = {
  openai: {
    apiKey,
    model,
    baseURL: 'https://api.groq.com/openai/v1',
  },
};

const client = createOpenAIClient(env);

try {
  const r = await client.chat.completions.create({
    model,
    messages: [
      {
        role: 'user',
        content: 'Responda apenas com a palavra OK. Não explique.',
      },
    ],
    max_tokens: 300,
    reasoning_effort: 'low',
  });

  const resposta = r.choices?.[0]?.message?.content;

  console.log('✔ A GROQ respondeu!');
  console.log('  Modelo:', model);
  console.log('  Resposta:', resposta || '(resposta vazia)');
  console.log(
    '  Tokens usados:',
    r.usage?.total_tokens ?? '(não informado)'
  );

  if (!resposta?.trim()) {
    console.error('✖ O modelo não retornou texto.');
    process.exitCode = 1;
  }
} catch (erro) {
  console.error('✖ A chamada à GROQ falhou.');
  console.error('  Status:', erro.status ?? 'não informado');
  console.error('  Motivo:', erro.message);
  process.exitCode = 1;
}

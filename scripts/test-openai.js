
// Uso: npm run ai:test
// Faz uma pergunta curta à OpenAI para validar a chave e o modelo.

import 'dotenv/config';
import { validateEnv } from '../src/config/env.js';
import { createOpenAIClient } from '../src/config/openai.js';

validateEnv(['OPENAI_API_KEY']);

const env = {
  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
  },
};

const client = createOpenAIClient(env);

try {
  const r = await client.responses.create({
    model: env.openai.model,
    input: 'Responda apenas com a palavra: OK',
    max_output_tokens: 20,
    store: false,
  });

  console.log('✔ A OpenAI respondeu!');
  console.log('  Modelo:', env.openai.model);
  console.log('  Resposta:', r.output_text);
  console.log('  Tokens usados:', r.usage?.total_tokens ?? '(não informado)');
} catch (erro) {
  console.error('✖ A chamada à OpenAI falhou.');

  if (erro.status === 401) {
    console.error('  Motivo: chave inválida (OPENAI_API_KEY).');
  } else if (erro.status === 404) {
    console.error(`  Motivo: modelo "${env.openai.model}" não encontrado ou indisponível.`);
  } else if (erro.status === 429) {
    console.error('  Motivo: limite de uso ou crédito insuficiente.');
  } else if (!erro.status) {
    console.error('  Motivo: falha de conexão com a OpenAI.');
  } else {
    console.error('  Motivo:', erro.status, erro.message);
  }

  process.exitCode = 1;
}

import { describe, it, expect } from 'vitest';
import { createConversationService } from '../../src/services/conversation.service.js';
import { createAiService } from '../../src/services/ai.service.js';
import { createToolExecutor } from '../../src/services/agent-tools.js';
import { createMessageIntake } from '../../src/services/message-intake.js';
import { createRateLimiter } from '../../src/utils/rate-limiter.js';
import { criarEnvDeTeste, loggerSilencioso } from '../helpers/test-env.js';
import { dizer } from '../helpers/fake-openai.js';
import { criarRepoEmMemoria } from '../helpers/fake-repo.js';
import { criarWhatsAppFalso } from '../helpers/fake-whatsapp.js';

/**
 * Por que este teste existe: no banco, duas chamadas SIMULTÂNEAS de getOrCreateSession para a mesma pessoa
 * podem criar duas conversas abertas. O Teela evita isso porque processa uma mensagem de cada pessoa por vez
 * (fila por pessoa). Este teste garante que essa proteção continue valendo.
 */
function montarComIaLenta() {
  const estado = { emAndamento: 0, maximoSimultaneo: 0, chamadas: 0 };
  const client = {
    chat: {
      completions: {
        create: async () => {
          estado.chamadas += 1;
          estado.emAndamento += 1;
          estado.maximoSimultaneo = Math.max(estado.maximoSimultaneo, estado.emAndamento);
          await new Promise((resolve) => setTimeout(resolve, 30));
          estado.emAndamento -= 1;
          return dizer('ok');
        },
      },
    },
  };
  const repo = criarRepoEmMemoria();
  const env = criarEnvDeTeste();
  const ai = createAiService({ client, env, executor: createToolExecutor({ repo, logger: loggerSilencioso }), logger: loggerSilencioso });
  const conversation = createConversationService({
    repo, ai, whatsapp: criarWhatsAppFalso(), intake: createMessageIntake({ repo, logger: loggerSilencioso }), env,
    logger: loggerSilencioso, rateLimiter: createRateLimiter({ max: 999, windowSeconds: 60 }),
  });
  return { estado, repo, conversation };
}

describe('concorrência: mensagens simultâneas', () => {
  it('duas mensagens da MESMA pessoa ao mesmo tempo são tratadas em série e numa única conversa', async () => {
    const { estado, repo, conversation } = montarComIaLenta();
    await Promise.all([
      conversation.handleMessage({ id: 'a', from: '5582911110001', text: 'ar quebrado' }),
      conversation.handleMessage({ id: 'b', from: '5582911110001', text: 'sala 3' }),
    ]);
    expect(estado.maximoSimultaneo).toBe(1);
    expect(estado.chamadas).toBe(2);
    expect(repo.estado.sessoes).toHaveLength(1);
  });

  it('a segunda mensagem já enxerga a primeira no histórico (a ordem é preservada)', async () => {
    const { repo, conversation } = montarComIaLenta();
    await Promise.all([
      conversation.handleMessage({ id: 'a', from: '5582911110001', text: 'primeira' }),
      conversation.handleMessage({ id: 'b', from: '5582911110001', text: 'segunda' }),
    ]);
    const ditas = repo.estado.mensagens.filter((m) => m.role === 'user').map((m) => m.content);
    expect(ditas).toEqual(['primeira', 'segunda']);
  });

  it('pessoas DIFERENTES são atendidas ao mesmo tempo (não existe trava global)', async () => {
    const { estado, conversation } = montarComIaLenta();
    await Promise.all([
      conversation.handleMessage({ id: 'a', from: '5582911110001', text: 'oi' }),
      conversation.handleMessage({ id: 'b', from: '5582911110002', text: 'oi' }),
    ]);
    expect(estado.maximoSimultaneo).toBe(2);
  });
});
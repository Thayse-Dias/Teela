import { describe, it, expect } from 'vitest';
import { createMessageIntake } from '../../src/services/message-intake.js';
import { loggerSilencioso } from '../helpers/test-env.js';

// Repositório falso que lembra os IDs já vistos, igual ao banco faria
function repoQueLembra() {
  const vistos = new Set();
  return {
    claimMessage: async (id) => {
      if (vistos.has(id)) return false;
      vistos.add(id);
      return true;
    },
  };
}

describe('createMessageIntake', () => {
  it('mensagem nova é aceita', async () => {
    const intake = createMessageIntake({ repo: repoQueLembra(), logger: loggerSilencioso });
    expect(await intake({ id: 'wamid.1', from: '5582999990000' })).toEqual({ status: 'nova' });
  });

  it('a mesma mensagem reenviada é ignorada como duplicada', async () => {
    const intake = createMessageIntake({ repo: repoQueLembra(), logger: loggerSilencioso });
    await intake({ id: 'wamid.1', from: '55' });
    expect(await intake({ id: 'wamid.1', from: '55' })).toEqual({ status: 'duplicada' });
  });

  it('mensagens com IDs diferentes são todas novas', async () => {
    const intake = createMessageIntake({ repo: repoQueLembra(), logger: loggerSilencioso });
    expect((await intake({ id: 'a', from: '55' })).status).toBe('nova');
    expect((await intake({ id: 'b', from: '55' })).status).toBe('nova');
  });
});
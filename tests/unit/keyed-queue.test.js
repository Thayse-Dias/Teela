import { describe, it, expect } from 'vitest';
import { createKeyedQueue } from '../../src/utils/keyed-queue.js';

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('createKeyedQueue', () => {
  it('tarefas da MESMA pessoa rodam uma de cada vez, na ordem', async () => {
    const fila = createKeyedQueue();
    const ordem = [];
    await Promise.all([
      fila.run('ana', async () => { await esperar(20); ordem.push('primeira'); }),
      fila.run('ana', async () => { ordem.push('segunda'); }),
    ]);
    expect(ordem).toEqual(['primeira', 'segunda']);
  });

  it('pessoas diferentes não esperam umas pelas outras', async () => {
    const fila = createKeyedQueue();
    const ordem = [];
    await Promise.all([
      fila.run('ana', async () => { await esperar(30); ordem.push('ana'); }),
      fila.run('bruno', async () => { ordem.push('bruno'); }),
    ]);
    expect(ordem).toEqual(['bruno', 'ana']);
  });

  it('se uma tarefa falhar, a próxima da mesma pessoa continua', async () => {
    const fila = createKeyedQueue();
    const primeira = fila.run('ana', async () => { throw new Error('falhou'); });
    await expect(primeira).rejects.toThrow('falhou');
    await expect(fila.run('ana', async () => 'ok')).resolves.toBe('ok');
  });
});
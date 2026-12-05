/**
 * Fila por pessoa: duas mensagens da MESMA pessoa nunca são processadas ao mesmo tempo.
 * Sem isso, se alguém mandasse "sala 3" e "ar-condicionado" em sequência rápida, a IA poderia
 * abrir dois chamados ou se confundir. Pessoas diferentes continuam sendo atendidas em paralelo.
 */
export function createKeyedQueue() {
  const filas = new Map();

  return {
    run(chave, tarefa) {
      const anterior = filas.get(chave) ?? Promise.resolve();
      const atual = anterior.catch(() => {}).then(tarefa);
      filas.set(chave, atual);
      atual.finally(() => { if (filas.get(chave) === atual) filas.delete(chave); }).catch(() => {});
      return atual;
    },
  };
}
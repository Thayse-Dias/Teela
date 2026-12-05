/**
 * Limite de mensagens por pessoa (janela deslizante, em memória).
 * Protege o seu bolso: sem isso, alguém poderia mandar milhares de mensagens e gerar uma conta enorme na OpenAI.
 */
export function createRateLimiter({ max, windowSeconds, now = () => Date.now() }) {
  const registros = new Map(); // pessoa -> horários das últimas mensagens
  const jaAvisados = new Set(); // quem já recebeu o aviso de "muitas mensagens"

  return {
    /** @returns {{ allowed: boolean, shouldNotify: boolean }} */
    check(chave) {
      const agora = now();
      const limite = agora - windowSeconds * 1000;
      const recentes = (registros.get(chave) ?? []).filter((t) => t > limite);

      if (recentes.length >= max) {
        registros.set(chave, recentes);
        const avisar = !jaAvisados.has(chave); // avisa só uma vez, para não responder spam com mais mensagens
        jaAvisados.add(chave);
        return { allowed: false, shouldNotify: avisar };
      }

      recentes.push(agora);
      registros.set(chave, recentes);
      jaAvisados.delete(chave);
      return { allowed: true, shouldNotify: false };
    },
  };
}
const TODOS_OS_PROTOCOLOS = /MNT-\d{4}-\d{4,}/gi;
const AFIRMA_REGISTRO =
  /\b(registrei|abri|criei|cadastrei)\b|\bfoi (registrad|abert|cri|cadastrad)|\bj[áa] (est[áa]|foi) (registrad|abert|cadastrad)|\bchamado (registrado|aberto|criado)\b/i;
export const FALLBACK_NAO_VERIFICADO =
  'Ainda não registrei nenhum chamado. Pode me confirmar o local, o equipamento e o que está acontecendo para eu abrir a solicitação?';
export const FALLBACK_VAZIO = 'Desculpe, não consegui entender. Pode descrever o problema com outras palavras?';
export function guardModelText(texto, turno) {
  const t = String(texto ?? '').trim();
  if (!t) return { text: FALLBACK_VAZIO, replaced: true, reason: 'vazio' };
  const citados = t.match(TODOS_OS_PROTOCOLOS) ?? [];
  if (citados.some((p) => !turno.protocolosConhecidos.has(p.toUpperCase()))) {
    return { text: FALLBACK_NAO_VERIFICADO, replaced: true, reason: 'protocolo_inventado' };
  }
  if (AFIRMA_REGISTRO.test(t) && turno.chamadosCriados === 0 && !turno.consultouChamado) {
    return { text: FALLBACK_NAO_VERIFICADO, replaced: true, reason: 'registro_nao_verificado' };
  }
  return { text: t, replaced: false };
}

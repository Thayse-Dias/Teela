import crypto from 'node:crypto';

/**
 * A Meta assina cada mensagem: ela mistura o conteúdo com o "App Secret" (HMAC-SHA256)
 * e manda o resultado no cabeçalho x-hub-signature-256.
 * Nós refazemos a conta. Se o resultado for igual, a mensagem é autêntica.
 */
export function computeSignature(rawBody, secret) {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function isValidSignature(rawBody, header, secret) {
  if (!secret || !header || !Buffer.isBuffer(rawBody)) return false;

  const esperada = Buffer.from(computeSignature(rawBody, secret));
  const recebida = Buffer.from(String(header));

  // timingSafeEqual exige tamanhos iguais; tamanhos diferentes já significam "inválida"
  if (esperada.length !== recebida.length) return false;

  // Comparação em tempo constante: não revela, pelo tempo de resposta, quantos caracteres acertaram
  return crypto.timingSafeEqual(esperada, recebida);
}
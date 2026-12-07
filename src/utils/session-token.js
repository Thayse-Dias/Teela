import crypto from 'node:crypto';

const emBase64 = (dados) => Buffer.from(dados).toString('base64url');
const assinar = (dados, segredo) => crypto.createHmac('sha256', segredo).update(dados).digest();

/**
 * O "crachá" de sessão: um texto com os dados da pessoa + uma assinatura feita com o segredo do servidor.
 * Quem não conhece o segredo não consegue fabricar nem alterar um crachá (a assinatura deixaria de bater).
 * Formato: dados.assinatura
 */
export function signSession(dados, segredo) {
  const corpo = emBase64(JSON.stringify(dados));
  return `${corpo}.${emBase64(assinar(corpo, segredo))}`;
}

/** Devolve os dados do crachá se ele é autêntico e não expirou; senão, null. */
export function verifySession(token, segredo, agora = Date.now()) {
  if (typeof token !== 'string' || !segredo) return null;
  const [corpo, assinatura, sobra] = token.split('.');
  if (!corpo || !assinatura || sobra !== undefined) return null;

  const esperada = assinar(corpo, segredo);
  let recebida;
  try {
    recebida = Buffer.from(assinatura, 'base64url');
  } catch {
    return null;
  }
  if (recebida.length !== esperada.length || !crypto.timingSafeEqual(recebida, esperada)) return null;

  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    if (!dados?.exp || dados.exp < agora) return null;
    return dados;
  } catch {
    return null;
  }
}

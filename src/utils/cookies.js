/** Lê o cabeçalho "Cookie" do navegador e devolve um objeto { nome: valor }. */
export function parseCookies(cabecalho) {
  const cookies = {};
  for (const parte of String(cabecalho ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i < 0) continue;
    const nome = parte.slice(0, i).trim();
    if (nome) cookies[nome] = decodeURIComponent(parte.slice(i + 1).trim());
  }
  return cookies;
}

/**
 * Monta o cabeçalho "Set-Cookie" com as proteções:
 *  HttpOnly       = o JavaScript da página NÃO consegue ler o cookie (protege contra roubo por script malicioso)
 *  SameSite=Strict = o navegador só envia o cookie em requisições que partem do próprio site
 *  Secure         = só trafega por HTTPS
 */
export function serializeCookie(nome, valor, { maxAgeSeconds, secure, path = '/admin' } = {}) {
  const atributos = [`${nome}=${encodeURIComponent(valor)}`, `Path=${path}`, 'HttpOnly', 'SameSite=Strict'];
  if (maxAgeSeconds !== undefined) atributos.push(`Max-Age=${maxAgeSeconds}`);
  if (secure) atributos.push('Secure');
  return atributos.join('; ');
}

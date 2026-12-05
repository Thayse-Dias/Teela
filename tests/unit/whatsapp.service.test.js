import { describe, it, expect, vi } from 'vitest';
import { createWhatsAppService } from '../../src/services/whatsapp.service.js';
import { createLogger } from '../../src/utils/logger.js';
import { criarEnvDeTeste, loggerSilencioso } from '../helpers/test-env.js';

const envReal = criarEnvDeTeste({ WHATSAPP_ACCESS_TOKEN: 'token-secreto', WHATSAPP_PHONE_NUMBER_ID: '111222' });

// "fetch" falso: devolve as respostas combinadas, na ordem
function fetchFalso(...respostas) {
  const chamadas = [];
  const fn = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    const r = respostas.shift() ?? { ok: true, status: 200 };
    if (r instanceof Error) throw r;
    return r;
  };
  return { fn, chamadas };
}
const OK = { ok: true, status: 200 };
const erro = (status) => ({ ok: false, status });

describe('sendText (envio real, com fetch falso)', () => {
  it('envia para a Graph API com o token e o formato certos', async () => {
    const { fn, chamadas } = fetchFalso(OK);
    const whatsapp = createWhatsAppService({ env: envReal, logger: loggerSilencioso, fetchImpl: fn });

    const r = await whatsapp.sendText('5582999990000', 'Olá!');

    expect(r).toEqual({ ok: true });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].url).toBe('https://graph.facebook.com/v22.0/111222/messages');
    expect(chamadas[0].opcoes.headers.Authorization).toBe('Bearer token-secreto');
    expect(JSON.parse(chamadas[0].opcoes.body)).toMatchObject({ messaging_product: 'whatsapp', to: '5582999990000', type: 'text', text: { body: 'Olá!' } });
  });

  it('erro nosso (ex.: 401): não repete e devolve ok:false', async () => {
    const { fn, chamadas } = fetchFalso(erro(401));
    const whatsapp = createWhatsAppService({ env: envReal, logger: loggerSilencioso, fetchImpl: fn });
    expect((await whatsapp.sendText('55', 'oi')).ok).toBe(false);
    expect(chamadas).toHaveLength(1);
  });

  it('erro passageiro (500): tenta mais uma vez e dá certo', async () => {
    const { fn, chamadas } = fetchFalso(erro(500), OK);
    const whatsapp = createWhatsAppService({ env: envReal, logger: loggerSilencioso, fetchImpl: fn });
    expect((await whatsapp.sendText('55', 'oi')).ok).toBe(true);
    expect(chamadas).toHaveLength(2);
  });

  it('falha de rede: nunca lança erro, devolve ok:false', async () => {
    const { fn } = fetchFalso(new Error('sem internet'), new Error('sem internet'));
    const whatsapp = createWhatsAppService({ env: envReal, logger: loggerSilencioso, fetchImpl: fn });
    await expect(whatsapp.sendText('55', 'oi')).resolves.toMatchObject({ ok: false });
  });

  it('o log da falha não mostra o token nem o telefone completo', async () => {
    const linhas = [];
    const logger = createLogger({ level: 'debug', destination: { write: (l) => linhas.push(l) } });
    const { fn } = fetchFalso(erro(403));
    await createWhatsAppService({ env: envReal, logger, fetchImpl: fn }).sendText('5582999990000', 'oi');
    const tudo = linhas.join('');
    expect(tudo).toContain('Falha ao enviar');
    expect(tudo).not.toContain('token-secreto');
    expect(tudo).not.toContain('5582999990000');
  });

  it('textos muito longos são divididos em várias mensagens', async () => {
    const { fn, chamadas } = fetchFalso();
    const whatsapp = createWhatsAppService({ env: envReal, logger: loggerSilencioso, fetchImpl: fn });
    await whatsapp.sendText('55', `${'a'.repeat(3000)}\n${'b'.repeat(3000)}`);
    expect(chamadas.length).toBeGreaterThan(1);
    chamadas.forEach((c) => expect(JSON.parse(c.opcoes.body).text.body.length).toBeLessThanOrEqual(4000));
  });
});

describe('sendText (modo simulado)', () => {
  it('sem credenciais: não chama a internet e mostra a resposta no terminal', async () => {
    const envSimulado = criarEnvDeTeste(); // sem token nem ID do número
    const { fn, chamadas } = fetchFalso();
    const espiao = vi.spyOn(console, 'log').mockImplementation(() => {});

    const r = await createWhatsAppService({ env: envSimulado, logger: loggerSilencioso, fetchImpl: fn }).sendText('5582999990000', 'Olá, sou o Teela');

    expect(r).toEqual({ ok: true, simulated: true });
    expect(chamadas).toHaveLength(0);
    const impresso = espiao.mock.calls.flat().join(' ');
    expect(impresso).toContain('Olá, sou o Teela');
    expect(impresso).toContain('*********0000'); // telefone mascarado
    espiao.mockRestore();
  });
});
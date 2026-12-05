import { describe, it, expect } from 'vitest';
import { createLogger, maskPhone } from '../../src/utils/logger.js';

// "Destino" falso: em vez de escrever no terminal, guarda as linhas para conferirmos
function criarLoggerDeTeste() {
  const linhas = [];
  const logger = createLogger({ level: 'info', destination: { write: (l) => linhas.push(JSON.parse(l)) } });
  return { logger, linhas };
}

describe('maskPhone', () => {
  it('mantém só os 4 últimos dígitos', () => {
    expect(maskPhone('5582999990000')).toBe('*********0000');
  });
  it('números muito curtos viram ****', () => {
    expect(maskPhone('123')).toBe('****');
  });
});

describe('logger', () => {
  it('mascara telefones, inclusive dentro de objetos', () => {
    const { logger, linhas } = criarLoggerDeTeste();
    logger.info({ from: '5582999990000', cliente: { phone: '5582988887777' } }, 'mensagem recebida');
    expect(linhas[0].from).toBe('*********0000');
    expect(linhas[0].cliente.phone).toBe('*********7777');
    expect(JSON.stringify(linhas[0])).not.toContain('99999');
  });

  it('oculta segredos', () => {
    const { logger, linhas } = criarLoggerDeTeste();
    logger.info({ accessToken: 'abc123', config: { apiKey: 'sk-secreta' } }, 'teste');
    expect(linhas[0].accessToken).toBe('[REDACTED]');
    expect(linhas[0].config.apiKey).toBe('[REDACTED]');
    expect(JSON.stringify(linhas[0])).not.toContain('sk-secreta');
  });

  it('registra erros com mensagem', () => {
    const { logger, linhas } = criarLoggerDeTeste();
    logger.error({ err: new Error('falhou') }, 'algo deu errado');
    expect(linhas[0].err.message).toBe('falhou');
  });

  it('respeita o nível: debug não aparece quando o nível é info', () => {
    const { logger, linhas } = criarLoggerDeTeste();
    logger.debug('detalhe');
    expect(linhas).toHaveLength(0);
  });
});
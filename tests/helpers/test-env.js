import { loadEnv } from '../../src/config/env.js';
import { createLogger } from '../../src/utils/logger.js';

export const APP_SECRET = 'segredo-de-teste';
export const VERIFY_TOKEN = 'token-de-verificacao';

/** Configuração falsa, só para testes */
export function criarEnvDeTeste(extra = {}) {
  return loadEnv({
    OPENAI_API_KEY: 'sk-teste',
    DATABASE_URL: 'postgres://teste',
    WHATSAPP_VERIFY_TOKEN: VERIFY_TOKEN,
    WHATSAPP_APP_SECRET: APP_SECRET,
    ...extra,
  });
}

/** Logger que não escreve nada, para os testes não poluírem o terminal */
export const loggerSilencioso = createLogger({ level: 'silent' });

/** Repositório falso: finge que o banco está funcionando */
export const repoFalso = { ping: async () => true };
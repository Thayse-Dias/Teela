import { describe, it, expect } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

const BASE = {
  DATABASE_URL: 'postgres://teste',
  WHATSAPP_VERIFY_TOKEN: 'token',
  WHATSAPP_APP_SECRET: 'segredo',
};

const OBRIGATORIAS = {
  OPENAI_API_KEY: 'sk-teste',
  ...BASE,
};

describe('loadEnv', () => {
  it('falha informando quais variáveis estão ausentes', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL, WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET, OPENAI_API_KEY/);
  });

  it('falha se faltar só uma', () => {
    const { WHATSAPP_APP_SECRET, ...semSegredo } = OBRIGATORIAS;
    expect(() => loadEnv(semSegredo)).toThrow(/WHATSAPP_APP_SECRET/);
  });

  it('aplica valores padrão quando só as obrigatórias são informadas', () => {
    const env = loadEnv(OBRIGATORIAS);
    expect(env.port).toBe(3000);
    expect(env.nodeEnv).toBe('development');
    expect(env.logLevel).toBe('info');
    expect(env.aiProvider).toBe('openai');
    expect(env.openai.model).toBe('gpt-4o-mini');
    expect(env.openai.baseURL).toBeUndefined();
    expect(env.whatsapp.verifyToken).toBe('token');
    expect(env.database.ssl).toBe(false);
    expect(env.sessionTtlMinutes).toBe(120);
    expect(env.rateLimit).toEqual({ max: 20, windowSeconds: 600 });
  });

  it('detecta Groq automaticamente quando GROQ_API_KEY é informada', () => {
    const env = loadEnv({ ...BASE, GROQ_API_KEY: 'gsk-teste' });
    expect(env.aiProvider).toBe('groq');
    expect(env.openai).toEqual({
      apiKey: 'gsk-teste',
      model: 'openai/gpt-oss-120b',
      baseURL: 'https://api.groq.com/openai/v1',
    });
  });

  it('respeita GROQ_MODEL e ignora string vazia', () => {
    expect(loadEnv({ ...BASE, GROQ_API_KEY: 'gsk-teste', GROQ_MODEL: 'llama-3.3-70b-versatile' }).openai.model).toBe('llama-3.3-70b-versatile');
    expect(loadEnv({ ...BASE, GROQ_API_KEY: 'gsk-teste', GROQ_MODEL: '' }).openai.model).toBe('openai/gpt-oss-120b');
  });

  it('AI_PROVIDER=groq exige GROQ_API_KEY', () => {
    expect(() => loadEnv({ ...OBRIGATORIAS, AI_PROVIDER: 'groq' })).toThrow(/GROQ_API_KEY/);
  });

  it('AI_PROVIDER=openai ignora GROQ_API_KEY presente', () => {
    const env = loadEnv({ ...OBRIGATORIAS, GROQ_API_KEY: 'gsk-teste', AI_PROVIDER: 'openai' });
    expect(env.aiProvider).toBe('openai');
    expect(env.openai.model).toBe('gpt-4o-mini');
    expect(env.openai.baseURL).toBeUndefined();
  });

  it('recusa AI_PROVIDER inválido', () => {
    expect(() => loadEnv({ ...OBRIGATORIAS, AI_PROVIDER: 'outro' })).toThrow(/AI_PROVIDER deve ser "groq" ou "openai"/);
  });

  it('ativa o SSL do banco quando DATABASE_SSL=true', () => {
    expect(loadEnv({ ...OBRIGATORIAS, DATABASE_SSL: 'true' }).database.ssl).toBe(true);
    expect(loadEnv({ ...OBRIGATORIAS, DATABASE_SSL: 'false' }).database.ssl).toBe(false);
  });

  it('respeita os valores informados', () => {
    const env = loadEnv({ ...OBRIGATORIAS, PORT: '4000', OPENAI_MODEL: 'outro-modelo' });
    expect(env.port).toBe(4000);
    expect(env.openai.model).toBe('outro-modelo');
  });

  it('sem credenciais do WhatsApp, entra em modo simulado', () => {
    expect(loadEnv(OBRIGATORIAS).whatsapp.simulated).toBe(true);
    const comUm = loadEnv({ ...OBRIGATORIAS, WHATSAPP_ACCESS_TOKEN: 'tok' });
    expect(comUm.whatsapp.simulated).toBe(true); // precisa dos dois
  });

  it('com token e ID do número, o envio é de verdade', () => {
    const env = loadEnv({ ...OBRIGATORIAS, WHATSAPP_ACCESS_TOKEN: 'tok', WHATSAPP_PHONE_NUMBER_ID: '123' });
    expect(env.whatsapp.simulated).toBe(false);
    expect(env.whatsapp.apiVersion).toBe('v22.0');
  });

  it('em produção, exige as credenciais do WhatsApp (nada de modo simulado em produção)', () => {
    expect(() => loadEnv({ ...OBRIGATORIAS, NODE_ENV: 'production' })).toThrow(/WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID/);
  });

  it('guarda só os dígitos do contato humano', () => {
    const env = loadEnv({ ...OBRIGATORIAS, HUMAN_CONTACT_NUMBER: '+55 (82) 98888-7777' });
    expect(env.human.number).toBe('5582988887777');
    expect(loadEnv(OBRIGATORIAS).human.number).toBeNull();
  });

  it('valores numéricos inválidos voltam ao padrão', () => {
    const env = loadEnv({ ...OBRIGATORIAS, SESSION_TTL_MINUTES: 'abc', RATE_LIMIT_MAX: '-5' });
    expect(env.sessionTtlMinutes).toBe(120);
    expect(env.rateLimit.max).toBe(20);
  });

  it('o painel só liga quando existe ADMIN_SESSION_SECRET', () => {
    expect(loadEnv(OBRIGATORIAS).admin.enabled).toBe(false);
    const env = loadEnv({ ...OBRIGATORIAS, ADMIN_SESSION_SECRET: 'a'.repeat(40) });
    expect(env.admin).toMatchObject({ enabled: true, sessionHours: 8, secureCookie: false });
  });

  it('recusa um segredo do painel curto demais', () => {
    expect(() => loadEnv({ ...OBRIGATORIAS, ADMIN_SESSION_SECRET: 'curto' })).toThrow(/32 caracteres/);
  });

  it('em produção o cookie do painel é "Secure" por padrão', () => {
    const env = loadEnv({
      ...OBRIGATORIAS,
      NODE_ENV: 'production',
      WHATSAPP_ACCESS_TOKEN: 't',
      WHATSAPP_PHONE_NUMBER_ID: '1',
      ADMIN_SESSION_SECRET: 'a'.repeat(40),
    });
    expect(env.admin.secureCookie).toBe(true);
  });

  it('por padrão, o Teela pede confirmação antes de abrir o chamado', () => {
    expect(loadEnv(OBRIGATORIAS).confirmarAntesDeAbrir).toBe(true);
  });

  it('CONFIRMAR_ANTES_DE_ABRIR=false desliga a confirmação (registro imediato)', () => {
    expect(loadEnv({ ...OBRIGATORIAS, CONFIRMAR_ANTES_DE_ABRIR: 'false' }).confirmarAntesDeAbrir).toBe(false);
    expect(loadEnv({ ...OBRIGATORIAS, CONFIRMAR_ANTES_DE_ABRIR: '0' }).confirmarAntesDeAbrir).toBe(false);
    expect(loadEnv({ ...OBRIGATORIAS, CONFIRMAR_ANTES_DE_ABRIR: 'true' }).confirmarAntesDeAbrir).toBe(true);
  });

  it('o certificado (CA) do banco é opcional', () => {
    expect(loadEnv(OBRIGATORIAS).database.sslCaPath).toBeNull();
    expect(loadEnv({ ...OBRIGATORIAS, DATABASE_SSL_CA_PATH: './certs/ca.crt' }).database.sslCaPath).toBe('./certs/ca.crt');
  });
});
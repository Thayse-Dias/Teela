import { describe, it, expect } from 'vitest';
import { guardModelText, FALLBACK_NAO_VERIFICADO, FALLBACK_VAZIO } from '../../src/services/guard.service.js';

const turno = (extra = {}) => ({ chamadosCriados: 0, protocolosConhecidos: new Set(), consultouChamado: false, ...extra });

describe('guardModelText: a barreira de saída', () => {
  it('bloqueia protocolo que o sistema não gerou', () => {
    const r = guardModelText('Seu chamado MNT-2026-000999 foi aberto!', turno());
    expect(r).toMatchObject({ replaced: true, reason: 'protocolo_inventado', text: FALLBACK_NAO_VERIFICADO });
  });

  it('bloqueia protocolo inventado também no formato novo (4 dígitos)', () => {
    const r = guardModelText('Seu chamado é o MNT-2026-1247!', turno());
    expect(r).toMatchObject({ replaced: true, reason: 'protocolo_inventado' });
  });

  it('bloqueia "registrei" quando nenhum chamado foi gravado', () => {
    for (const texto of ['Pronto, registrei seu chamado.', 'O chamado foi registrado com sucesso', 'Já está aberto, fique tranquilo']) {
      expect(guardModelText(texto, turno()).replaced).toBe(true);
    }
  });

  it('deixa passar o protocolo de um chamado realmente consultado', () => {
    const verificado = turno({ consultouChamado: true, protocolosConhecidos: new Set(['MNT-2026-000001']) });
    const r = guardModelText('O chamado MNT-2026-000001 foi aberto ontem e está em andamento.', verificado);
    expect(r.replaced).toBe(false);
  });

  it('deixa passar perguntas normais', () => {
    expect(guardModelText('Qual é o local exato do problema?', turno()).replaced).toBe(false);
  });

  it('troca resposta vazia por uma mensagem educada', () => {
    expect(guardModelText('   ', turno()).text).toBe(FALLBACK_VAZIO);
  });
});

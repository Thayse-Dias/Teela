import { describe, it, expect } from 'vitest';
import { extractMessages } from '../../src/utils/message-parser.js';

// Monta um payload no formato da Meta
const payload = (mensagens) => ({
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ value: { messages: mensagens } }] }],
});

describe('extractMessages', () => {
  it('extrai remetente, id e texto', () => {
    const [m] = extractMessages(payload([{ id: 'wamid.1', from: '5582999990000', type: 'text', text: { body: '  Ar quebrado  ' } }]));
    expect(m).toMatchObject({ id: 'wamid.1', from: '5582999990000', text: 'Ar quebrado', processable: true });
  });

  it('mensagem vazia não é processável', () => {
    const [m] = extractMessages(payload([{ id: '1', from: '55', type: 'text', text: { body: '   ' } }]));
    expect(m.processable).toBe(false);
  });

  it('imagem e áudio não são processáveis', () => {
    const lista = extractMessages(payload([{ id: '1', from: '55', type: 'image' }, { id: '2', from: '55', type: 'audio' }]));
    expect(lista.every((m) => !m.processable)).toBe(true);
  });

  it('ignora eventos de status e payloads estranhos, sem dar erro', () => {
    const status = { entry: [{ changes: [{ value: { statuses: [{ id: 'x', status: 'read' }] } }] }] };
    expect(extractMessages(status)).toEqual([]);
    for (const ruim of [null, undefined, 'texto', 42, {}, { entry: 'x' }, { entry: [null] }]) {
      expect(extractMessages(ruim)).toEqual([]);
    }
  });

  it('remove caracteres de controle e limita o tamanho', () => {
    const [m] = extractMessages(payload([{ id: '1', from: '55', type: 'text', text: { body: `a\u0000b${'x'.repeat(2000)}` } }]));
    expect(m.text.startsWith('ab')).toBe(true);
    expect(m.text.length).toBe(1000);
  });
});
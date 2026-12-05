import { describe, it, expect } from 'vitest';
import { detectEmergency, buildSafetyMessage } from '../../src/services/safety.service.js';

describe('detectEmergency: situações de risco são detectadas', () => {
  it.each([
    ['Levei um choque na tomada do corredor', 'eletrico'],
    ['tem um fio descascado soltando FAÍSCA', 'eletrico'],
    ['O quadro de luz está com cheiro de queimado', 'eletrico'],
    ['deu curto-circuito na sala de reuniões', 'eletrico'],
    ['Tá pegando fogo na copa!', 'fogo'],
    ['muita fumaça saindo da sala', 'fogo'],
    ['sinto cheiro de gás na cozinha', 'gas'],
    ['tem alguém preso no elevador', 'vida'],
    ['uma pessoa desmaiou no 2º andar', 'vida'],
  ])('"%s" -> %s', (texto, tipo) => {
    expect(detectEmergency(texto)?.type).toBe(tipo);
  });
});

describe('detectEmergency: pedidos comuns NÃO disparam alarme', () => {
  it.each([
    'O ar-condicionado da sala de reuniões não liga',
    'a torneira do banheiro está pingando',
    'preciso trocar uma lâmpada queimada',
    'o fogão industrial da cozinha precisa de revisão',
    'qual o horário da manutenção?',
  ])('"%s"', (texto) => {
    expect(detectEmergency(texto)).toBeNull();
  });

  it('texto vazio não é emergência', () => {
    expect(detectEmergency('')).toBeNull();
    expect(detectEmergency(null)).toBeNull();
  });
});

describe('buildSafetyMessage', () => {
  it('toda mensagem orienta a se afastar e a ligar para os bombeiros', () => {
    for (const tipo of ['eletrico', 'fogo', 'gas', 'vida']) {
      const msg = buildSafetyMessage(tipo);
      expect(msg).toMatch(/193/);
      expect(msg).toMatch(/afaste|saia/i);
    }
  });

  it('tipo desconhecido usa a mensagem mais geral, nunca falha', () => {
    expect(buildSafetyMessage('xyz')).toMatch(/risco à vida/);
  });
});
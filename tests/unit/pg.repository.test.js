import { describe, it, expect } from 'vitest';
import { createRepository } from '../../src/repositories/pg.repository.js';

/**
 * Pool FALSO: não fala com banco nenhum. Guarda cada consulta (texto SQL + parâmetros) e devolve respostas combinadas.
 * Aqui conferimos o que o repositório PEDE ao banco e como TRADUZ o que volta.
 * (O comportamento do SQL em si é conferido de verdade pelo "npm run db:smoke".)
 */
function poolFalso(...respostas) {
  const chamadas = [];
  return {
    chamadas,
    query: async (texto, parametros) => {
      chamadas.push({ texto: texto.replace(/\s+/g, ' ').trim(), parametros });
      const r = respostas.shift() ?? { rows: [], rowCount: 0 };
      if (r instanceof Error) throw r;
      return r;
    },
  };
}
const linhas = (...rows) => ({ rows, rowCount: rows.length });

const LINHA_DO_BANCO = {
  id: '7', protocol: 'MNT-2026-1247', requester_phone: '5582911110001', category: 'Climatização', priority: 'media',
  priority_reason: 'base', status: 'aberto', location: 'Quarto 305', equipment: 'Ar-condicionado',
  description: 'não gela', created_at: new Date('2026-12-03T10:00:00Z'), updated_at: new Date('2026-12-03T10:05:00Z'),
};

describe('ping', () => {
  it('pergunta "select 1" e responde true', async () => {
    const pool = poolFalso();
    expect(await createRepository(pool).ping()).toBe(true);
    expect(pool.chamadas[0].texto).toBe('select 1');
  });
  it('se o banco falhar, o erro sobe (o /health responde 503)', async () => {
    await expect(createRepository(poolFalso(new Error('sem conexão'))).ping()).rejects.toThrow('sem conexão');
  });
});

describe('claimMessage (mensagem repetida)', () => {
  it('mensagem nova: o banco insere uma linha e devolve true', async () => {
    const pool = poolFalso({ rows: [{ wa_message_id: 'wamid.1' }], rowCount: 1 });
    expect(await createRepository(pool).claimMessage('wamid.1', '5582911110001')).toBe(true);
    expect(pool.chamadas[0].parametros).toEqual(['wamid.1', '5582911110001']);
    expect(pool.chamadas[0].texto).toMatch(/insert into processed_messages/);
    expect(pool.chamadas[0].texto).toMatch(/on conflict do nothing/);
  });
  it('mensagem já vista: nenhuma linha inserida, devolve false', async () => {
    expect(await createRepository(poolFalso({ rows: [], rowCount: 0 })).claimMessage('wamid.1', '55')).toBe(false);
  });
});

describe('getOrCreateSession', () => {
  it('conversa em andamento: reaproveita com UMA consulta', async () => {
    const pool = poolFalso({ rows: [{ id: 'abc' }], rowCount: 1 });
    expect(await createRepository(pool).getOrCreateSession('5582911110001', 120)).toEqual({ id: 'abc' });
    expect(pool.chamadas).toHaveLength(1);
    expect(pool.chamadas[0].parametros).toEqual(['5582911110001', 120]);
  });

  it('sem conversa recente: encerra as antigas da pessoa e abre uma nova', async () => {
    const pool = poolFalso({ rows: [], rowCount: 0 }, { rows: [], rowCount: 2 }, { rows: [{ id: 'nova' }], rowCount: 1 });
    expect(await createRepository(pool).getOrCreateSession('5582911110001', 60)).toEqual({ id: 'nova' });
    expect(pool.chamadas).toHaveLength(3);
    expect(pool.chamadas[1].texto).toMatch(/update sessions set closed_at = now\(\) where phone = \$1 and closed_at is null/);
    expect(pool.chamadas[1].parametros).toEqual(['5582911110001']);
    expect(pool.chamadas[2].texto).toMatch(/insert into sessions/);
  });

  it('usa 120 minutos quando o tempo não é informado', async () => {
    const pool = poolFalso({ rows: [{ id: 'a' }], rowCount: 1 });
    await createRepository(pool).getOrCreateSession('55');
    expect(pool.chamadas[0].parametros).toEqual(['55', 120]);
  });
});

describe('mensagens e histórico', () => {
  it('addMessage grava na ordem sessão, papel, texto', async () => {
    const pool = poolFalso();
    await createRepository(pool).addMessage('s1', 'user', 'oi');
    expect(pool.chamadas[0].parametros).toEqual(['s1', 'user', 'oi']);
  });

  it('getHistory pede as mais recentes e devolve da mais antiga para a mais nova', async () => {
    const pool = poolFalso(linhas({ role: 'assistant', content: 'Qual o local?' }, { role: 'user', content: 'ar quebrado' }));
    const historico = await createRepository(pool).getHistory('s1', 5);
    expect(pool.chamadas[0].texto).toMatch(/order by id desc limit \$2/);
    expect(pool.chamadas[0].parametros).toEqual(['s1', 5]);
    expect(historico.map((m) => m.content)).toEqual(['ar quebrado', 'Qual o local?']);
  });

  it('closeSession encerra a conversa indicada', async () => {
    const pool = poolFalso();
    await createRepository(pool).closeSession('s1');
    expect(pool.chamadas[0].parametros).toEqual(['s1']);
    expect(pool.chamadas[0].texto).toMatch(/set closed_at = now\(\)/);
  });
});

describe('rascunho do chamado', () => {
  it('saveDraft guarda os dados como JSON e saveDraft(null) apaga', async () => {
    const pool = poolFalso();
    const repo = createRepository(pool);
    await repo.saveDraft('s1', { local: 'Quarto 305', equipamento: 'Ar-condicionado' });
    await repo.saveDraft('s1', null);
    expect(pool.chamadas[0].parametros).toEqual(['s1', JSON.stringify({ local: 'Quarto 305', equipamento: 'Ar-condicionado' })]);
    expect(pool.chamadas[0].texto).toMatch(/\$2::jsonb/);
    expect(pool.chamadas[1].parametros).toEqual(['s1', null]);
  });

  it('getDraft devolve o rascunho, ou null se não houver (ou se a conversa não existir)', async () => {
    const repo = (r) => createRepository(poolFalso(r));
    expect(await repo(linhas({ draft: { local: 'Quarto 305' } })).getDraft('s1')).toEqual({ local: 'Quarto 305' });
    expect(await repo(linhas({ draft: null })).getDraft('s1')).toBeNull();
    expect(await repo(linhas()).getDraft('inexistente')).toBeNull();
  });
});

describe('chamados', () => {
  const dados = { phone: '5582911110001', categoria: 'Climatização', prioridade: 'media', motivoPrioridade: 'base', local: 'Quarto 305', equipamento: 'Ar-condicionado', descricao: 'não gela' };

  it('createTicket envia os campos na ordem das colunas e traduz a linha devolvida', async () => {
    const pool = poolFalso(linhas(LINHA_DO_BANCO));
    const chamado = await createRepository(pool).createTicket(dados);
    expect(pool.chamadas[0].parametros).toEqual(['5582911110001', 'Climatização', 'media', 'base', 'Quarto 305', 'Ar-condicionado', 'não gela']);
    expect(pool.chamadas[0].texto).toMatch(/insert into tickets \(requester_phone, category, priority, priority_reason, location, equipment, description\)/);
    expect(chamado).toMatchObject({
      id: 7, protocol: 'MNT-2026-1247', requesterPhone: '5582911110001', category: 'Climatização', priority: 'media',
      status: 'aberto', location: 'Quarto 305', equipment: 'Ar-condicionado', description: 'não gela',
    });
  });

  it('sem motivo de prioridade, grava null (nunca "undefined")', async () => {
    const pool = poolFalso(linhas(LINHA_DO_BANCO));
    await createRepository(pool).createTicket({ ...dados, motivoPrioridade: undefined });
    expect(pool.chamadas[0].parametros[3]).toBeNull();
  });

  it('se o banco recusar (ex.: categoria inválida), o erro sobe', async () => {
    const erro = Object.assign(new Error('violates check constraint'), { code: '23514' });
    await expect(createRepository(poolFalso(erro)).createTicket(dados)).rejects.toThrow('check constraint');
  });

  it('ISOLAMENTO: getTicketForRequester filtra por protocolo E por telefone dentro da própria consulta', async () => {
    const pool = poolFalso(linhas(LINHA_DO_BANCO));
    const chamado = await createRepository(pool).getTicketForRequester('MNT-2026-1247', '5582911110001');
    expect(pool.chamadas[0].texto).toMatch(/where protocol = \$1 and requester_phone = \$2/);
    expect(pool.chamadas[0].parametros).toEqual(['MNT-2026-1247', '5582911110001']);
    expect(chamado.protocol).toBe('MNT-2026-1247');
  });

  it('chamado de outra pessoa (nenhuma linha): devolve null', async () => {
    expect(await createRepository(poolFalso(linhas())).getTicketForRequester('MNT-2026-1247', '5582900000000')).toBeNull();
  });

  it('listTicketsByRequester traduz cada linha e usa o limite informado', async () => {
    const pool = poolFalso(linhas(LINHA_DO_BANCO, { ...LINHA_DO_BANCO, id: '6', protocol: 'MNT-2026-1246' }));
    const lista = await createRepository(pool).listTicketsByRequester('5582911110001', 2);
    expect(pool.chamadas[0].texto).toMatch(/where requester_phone = \$1 order by id desc limit \$2/);
    expect(pool.chamadas[0].parametros).toEqual(['5582911110001', 2]);
    expect(lista.map((c) => c.protocol)).toEqual(['MNT-2026-1247', 'MNT-2026-1246']);
  });
});

describe('segurança das consultas', () => {
  it('nenhum valor vindo do usuário é colado no texto SQL (tudo vai por parâmetros)', async () => {
    const perigoso = "x'; drop table tickets; --";
    const pool = poolFalso(linhas(LINHA_DO_BANCO), linhas(), { rows: [], rowCount: 0 });
    const repo = createRepository(pool);
    await repo.createTicket({ phone: perigoso, categoria: 'Outros', prioridade: 'baixa', local: perigoso, equipamento: perigoso, descricao: perigoso });
    await repo.getTicketForRequester(perigoso, perigoso);
    await repo.claimMessage(perigoso, perigoso);
    for (const { texto, parametros } of pool.chamadas) {
      expect(texto).not.toContain('drop table');
      expect(parametros).toContain(perigoso);
    }
  });
});

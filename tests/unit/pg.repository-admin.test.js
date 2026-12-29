import { describe, it, expect, vi } from 'vitest';
import { createRepository } from '../../src/repositories/pg.repository.js';

const linhaTicket = (extra = {}) => ({
  id: '10',
  protocol: 'MNT-2026-0010',
  requester_phone: '5582911110001',
  category: 'Climatização',
  priority: 'alta',
  priority_reason: 'não esfria',
  status: 'aberto',
  location: 'Quarto 305',
  equipment: 'Ar-condicionado',
  description: 'Não está gelando',
  created_at: '2026-12-29T12:00:00Z',
  updated_at: '2026-12-29T12:00:00Z',
  ...extra,
});

describe('pg.repository (painel administrativo)', () => {
  it('getTicketById converte para camelCase e devolve null se não existir', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [linhaTicket()] })
      .mockResolvedValueOnce({ rows: [] });
    const repo = createRepository({ query });

    const encontrado = await repo.getTicketById(10);
    expect(encontrado).toMatchObject({
      id: 10,
      protocol: 'MNT-2026-0010',
      requesterPhone: '5582911110001',
      priorityReason: 'não esfria',
      status: 'aberto',
    });
    expect(query).toHaveBeenNthCalledWith(1, 'select * from tickets where id = $1', [10]);
    expect(await repo.getTicketById(999)).toBeNull();
  });

  it('listTickets sem filtros aplica ordenação e paginação padrão', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ total: 1 }] })
      .mockResolvedValueOnce({ rows: [linhaTicket()] });
    const repo = createRepository({ query });

    const r = await repo.listTickets();
    expect(r.total).toBe(1);
    expect(r.limit).toBe(50);
    expect(r.offset).toBe(0);
    expect(r.items).toHaveLength(1);
    expect(query.mock.calls[0][0]).not.toContain('where ');
    expect(query.mock.calls[1][1]).toEqual([50, 0]);
  });

  it('listTickets aplica filtros parametrizados e escapa curingas na busca', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ total: 0 }] })
      .mockResolvedValueOnce({ rows: [] });
    const repo = createRepository({ query });

    await repo.listTickets({
      status: 'aberto',
      priority: 'critica',
      category: 'Elétrica',
      search: '  100%_ok\\x  ',
      limit: 20,
      offset: 10,
    });

    const [sqlCount, paramsCount] = query.mock.calls[0];
    expect(sqlCount).toContain('status = $1');
    expect(sqlCount).toContain('priority = $2');
    expect(sqlCount).toContain('category = $3');
    expect(sqlCount).toContain("escape '\\'");
    expect(paramsCount).toEqual(['aberto', 'critica', 'Elétrica', '%100\\%\\_ok\\\\x%']);
    expect(query.mock.calls[1][1]).toEqual(['aberto', 'critica', 'Elétrica', '%100\\%\\_ok\\\\x%', 20, 10]);
  });

  it('listTickets limita limit entre 1 e 100 e impede offset negativo', async () => {
    const query = vi.fn()
      .mockResolvedValue({ rows: [] });
    const repo = createRepository({ query });

    const r = await repo.listTickets({ limit: 500, offset: -10, search: '   ' });
    expect(r).toMatchObject({ total: 0, limit: 100, offset: 0 });
    expect(query.mock.calls[1][1]).toEqual([100, 0]);
  });

  it('getTicketSummary devolve contadores estruturados e trata linha vazia', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({
        rows: [{
          total: 12,
          aberto: 4,
          em_andamento: 3,
          aguardando: 1,
          concluido: 3,
          cancelado: 1,
          criticos_abertos: 2,
          altas_abertas: 3,
        }],
      })
      .mockResolvedValueOnce({ rows: [] });
    const repo = createRepository({ query });

    expect(await repo.getTicketSummary()).toEqual({
      total: 12,
      byStatus: { aberto: 4, em_andamento: 3, aguardando: 1, concluido: 3, cancelado: 1 },
      criticosAbertos: 2,
      altasAbertas: 3,
    });

    expect(await repo.getTicketSummary()).toEqual({
      total: 0,
      byStatus: { aberto: 0, em_andamento: 0, aguardando: 0, concluido: 0, cancelado: 0 },
      criticosAbertos: 0,
      altasAbertas: 0,
    });
  });

  it('updateTicket atualiza só campos permitidos e ignora propriedades desconhecidas', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [linhaTicket({ status: 'em_andamento', location: 'Sala 2' })] });
    const repo = createRepository({ query });

    const r = await repo.updateTicket(10, { status: 'em_andamento', location: 'Sala 2', id: 999, protocolo: 'X' });
    expect(r).toMatchObject({ id: 10, status: 'em_andamento', location: 'Sala 2' });
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('status = $2');
    expect(sql).toContain('location = $3');
    expect(sql).toContain('updated_at = now()');
    expect(sql).not.toContain('protocolo');
    expect(params).toEqual([10, 'em_andamento', 'Sala 2']);
  });

  it('updateTicket sem campos válidos apenas consulta getTicketById', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [linhaTicket()] });
    const repo = createRepository({ query });

    const r = await repo.updateTicket(10, {});
    expect(r.id).toBe(10);
    expect(query).toHaveBeenCalledWith('select * from tickets where id = $1', [10]);
  });

  it('updateTicket devolve null quando o chamado não existe', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [] });
    const repo = createRepository({ query });
    expect(await repo.updateTicket(404, { status: 'concluido' })).toBeNull();
  });
});
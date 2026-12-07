// Uso: npm run db:smoke
// "Teste de fumaça": grava e lê dados de verdade no banco usando um telefone FALSO,
// confere se tudo funciona e apaga o que criou. Não deixa lixo no banco.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { loadEnv } from '../src/config/env.js';
import { createPool } from '../src/config/database.js';
import { createRepository } from '../src/repositories/pg.repository.js';

const FONE_TESTE = '0000000000';
const FONE_OUTRO = '1111111111';
const ID_MSG = `teste-fumaca-${Date.now()}`;

const env = loadEnv();
const pool = createPool(env);
const repo = createRepository(pool);

async function limpar() {
  await pool.query('delete from tickets where requester_phone = any($1)', [[FONE_TESTE, FONE_OUTRO]]);
  await pool.query('delete from sessions where phone = any($1)', [[FONE_TESTE, FONE_OUTRO]]); // apaga as mensagens junto
  await pool.query('delete from processed_messages where wa_message_id = $1', [ID_MSG]);
}

try {
  await limpar();

  assert.equal(await repo.ping(), true);
  console.log('✔ ping: o banco responde');

  assert.equal(await repo.claimMessage(ID_MSG, FONE_TESTE), true);
  assert.equal(await repo.claimMessage(ID_MSG, FONE_TESTE), false);
  console.log('✔ mensagem repetida é detectada (1ª vez: nova, 2ª vez: duplicada)');

  const s1 = await repo.getOrCreateSession(FONE_TESTE, 120);
  const s2 = await repo.getOrCreateSession(FONE_TESTE, 120);
  assert.equal(s1.id, s2.id);
  await repo.addMessage(s1.id, 'user', 'O ar-condicionado parou');
  await repo.addMessage(s1.id, 'assistant', 'Qual é o local?');
  const historico = await repo.getHistory(s1.id);
  assert.deepEqual(historico.map((m) => m.role), ['user', 'assistant']);
  console.log('✔ sessão reaproveitada e histórico gravado na ordem certa');

  // Rascunho do chamado (aguardando o "sim" da pessoa)
  assert.equal(await repo.getDraft(s1.id), null);
  await repo.saveDraft(s1.id, { local: 'Quarto 305', equipamento: 'Ar-condicionado' });
  assert.deepEqual(await repo.getDraft(s1.id), { local: 'Quarto 305', equipamento: 'Ar-condicionado' });
  await repo.saveDraft(s1.id, null);
  assert.equal(await repo.getDraft(s1.id), null);
  console.log('✔ rascunho do chamado: guardar, ler e apagar');

  await repo.closeSession(s1.id);
  const s3 = await repo.getOrCreateSession(FONE_TESTE, 120);
  assert.notEqual(s3.id, s1.id);
  console.log('✔ sessão encerrada: a próxima mensagem abre uma conversa nova');

  const chamado = await repo.createTicket({
    phone: FONE_TESTE, categoria: 'Climatização', prioridade: 'media', motivoPrioridade: 'teste',
    local: 'Sala de reuniões', equipamento: 'Ar-condicionado', descricao: 'Não gela',
  });
  assert.match(chamado.protocol, /^MNT-\d{4}-\d{4,}$/);
  assert.equal(chamado.status, 'aberto');
  console.log(`✔ chamado gravado com protocolo gerado pelo banco (${chamado.protocol})`);

  assert.equal((await repo.getTicketForRequester(chamado.protocol, FONE_TESTE)).protocol, chamado.protocol);
  assert.equal(await repo.getTicketForRequester(chamado.protocol, FONE_OUTRO), null);
  console.log('✔ isolamento: outra pessoa NÃO consegue ver o chamado');

  assert.equal((await repo.listTicketsByRequester(FONE_TESTE)).length, 1);
  console.log('✔ listagem dos chamados da própria pessoa');

  await assert.rejects(
    repo.createTicket({ phone: FONE_TESTE, categoria: 'Magia', prioridade: 'media', local: 'x', equipamento: 'y', descricao: 'z' }),
  );
  console.log('✔ o banco recusa categoria inválida');

  console.log('\n✔ Tudo certo! (dados de teste apagados)');
} catch (erro) {
  console.error('\n✖ Falhou:', erro.message);
  process.exitCode = 1;
} finally {
  await limpar().catch(() => {});
  await pool.end();
}

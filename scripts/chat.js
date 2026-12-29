// Uso:  npm run chat                      (conversa usando o número de teste 5500000000001)
//       npm run chat -- 5500000000007     (outro número de teste)
//
// Conversa com o Teela direto no terminal: sem servidor, sem segundo terminal e sem WhatsApp.
// Você digita, o Teela responde na hora e mostra o que ficou gravado no banco.
// Usa o banco e a IA de verdade, mas NUNCA envia mensagem de verdade e só aceita números de TESTE (55 00 00...).
import 'dotenv/config';
import { randomInt } from 'node:crypto';
import readline from 'node:readline';
import { loadEnv } from '../src/config/env.js';
import { createPool } from '../src/config/database.js';
import { createOpenAIClient } from '../src/config/openai.js';
import { createLogger, maskPhone } from '../src/utils/logger.js';
import { createRateLimiter } from '../src/utils/rate-limiter.js';
import { createRepository } from '../src/repositories/pg.repository.js';
import { createMessageIntake } from '../src/services/message-intake.js';
import { createToolExecutor } from '../src/services/agent-tools.js';
import { createAiService } from '../src/services/ai.service.js';
import { createConversationService } from '../src/services/conversation.service.js';
import { STATUS_LABELS, PRIORITY_LABELS } from '../src/config/business-rules.js';

const NUMERO_DE_TESTE = /^550000\d{6,8}$/; // faixa fictícia: nunca coincide com uma pessoa real
const novoNumero = () => `550000${String(randomInt(0, 1_000_000)).padStart(6, '0')}`;

let fone = process.argv[2] ?? '5500000000001';
if (!NUMERO_DE_TESTE.test(fone)) {
  console.error('✖ Use um número de TESTE, no formato 550000XXXXXX (ex.: 5500000000001). Isso protege os dados de pessoas reais.');
  process.exit(1);
}

const env = loadEnv();
const logger = createLogger({ level: process.argv.includes('--logs') ? env.logLevel : 'silent' });
const pool = createPool(env, { logger });
const repo = createRepository(pool);

// WhatsApp de mentirinha: mostra a resposta na tela em vez de enviar
const whatsapp = {
  async sendText(para, texto) {
    const quem = para === env.human.number ? '🔔 ALERTA PARA A EQUIPE (não enviado)' : '🤖 Teela';
    console.log(`\n${quem}\n${'─'.repeat(52)}\n${texto}\n${'─'.repeat(52)}`);
    return { ok: true };
  },
};

const executor = createToolExecutor({ repo, logger, confirmarAntes: env.confirmarAntesDeAbrir });
const ai = createAiService({ client: createOpenAIClient(env), env, executor, logger });
const conversation = createConversationService({
  repo, ai, whatsapp, intake: createMessageIntake({ repo, logger }), env, logger,
  rateLimiter: createRateLimiter({ max: 10_000, windowSeconds: 60 }),
});

async function mostrarEstado() {
  const chamados = await repo.listTicketsByRequester(fone, 5);
  const sessao = (await pool.query(
    'select draft from sessions where phone = $1 and closed_at is null order by last_activity_at desc limit 1',
    [fone],
  )).rows[0];

  console.log(`\n  ── o que está gravado para ${maskPhone(fone)} ──`);
  if (chamados.length === 0) console.log('  chamados: nenhum');
  for (const c of chamados) {
    console.log(`  chamado ${c.protocol} | prioridade ${PRIORITY_LABELS[c.priority]} | ${STATUS_LABELS[c.status]} | ${c.location} / ${c.equipment}`);
  }
  console.log(`  aguardando o seu "sim": ${sessao?.draft ? `${sessao.draft.local} / ${sessao.draft.equipamento}` : 'não'}`);
}

async function limpar() {
  await pool.query('delete from tickets where requester_phone = $1', [fone]);
  await pool.query('delete from sessions where phone = $1', [fone]);
  await pool.query('delete from processed_messages where phone = $1', [fone]);
  console.log(`  ✔ Dados de teste de ${maskPhone(fone)} apagados.`);
}

const AJUDA = `
  /estado   mostra os chamados e o rascunho gravados para este número
  /limpar   apaga os dados de teste deste número
  /novo     passa a conversar como se fosse outra pessoa (outro número de teste)
  /sair     encerra
  Qualquer outra coisa é enviada ao Teela, como se fosse uma mensagem de WhatsApp.`;

console.log(`\n💬 Conversa de teste com o Teela, como ${maskPhone(fone)}.`);
console.log(`   Confirmação antes de abrir o chamado: ${env.confirmarAntesDeAbrir ? 'LIGADA' : 'desligada'}. Digite /ajuda para ver os comandos.`);

const leitor = readline.createInterface({ input: process.stdin, terminal: false });
let contador = 0;
process.stdout.write('\nVocê> ');

try {
  for await (const entrada of leitor) {
    const linha = entrada.trim();
    if (linha === '/sair') break;
    if (linha === '/ajuda') console.log(AJUDA);
    else if (linha === '/estado') await mostrarEstado();
    else if (linha === '/limpar') await limpar();
    else if (linha === '/novo') {
      fone = novoNumero();
      console.log(`  ✔ Agora você é ${maskPhone(fone)} (número de teste).`);
    } else if (linha) {
      contador += 1;
      await conversation.handleMessage({ id: `chat-${Date.now()}-${contador}`, from: fone, text: linha, type: 'text', processable: true });
      await mostrarEstado();
    }
    process.stdout.write('\nVocê> ');
  }
} finally {
  console.log('\nAté logo!');
  await pool.end();
}

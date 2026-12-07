import {
  CATEGORIES,
  BASE_PRIORITY_BY_CATEGORY,
  PRIORITY_KEYWORD_RULES,
  PRIORITY_RANK,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '../config/business-rules.js';
import { normalize, matchesKeyword, truncate } from '../utils/text.js';

// MNT-2026-1247: ano e número sequencial (4 dígitos ou mais; os antigos de 6 dígitos continuam valendo)
export const PROTOCOL_REGEX = /MNT-\d{4}-\d{4,}/i;

// Valores "de enchimento" que a IA poderia usar para escapar de perguntar. Tratamos como "não informado".
const ENCHIMENTOS = new Set(['nao informado', 'n/a', 'na', 'desconhecido', 'nao sei', 'indefinido', 'null', 'undefined', '-', '?']);

/** Acha um protocolo dentro de um texto: "como está o mnt-2026-1247?" -> "MNT-2026-1247" */
export function extractProtocol(texto) {
  const m = String(texto ?? '').match(PROTOCOL_REGEX);
  return m ? m[0].toUpperCase() : null;
}

/**
 * CAMADA 2: sugere a prioridade pelas regras da empresa (nunca pela IA).
 *  1) parte da prioridade-base da categoria;
 *  2) palavras de "alta" elevam (nunca reduzem);
 *  3) palavras de "baixa" só reduzem quando não há nenhuma de "alta".
 */
export function suggestPriority({ categoria, descricao = '', equipamento = '', local = '' }) {
  let prioridade = BASE_PRIORITY_BY_CATEGORY[categoria] ?? 'baixa';
  const n = normalize(`${descricao} ${equipamento} ${local}`);
  const casa = (regra) => regra.keywords.some((palavra) => matchesKeyword(n, palavra));

  const alta = PRIORITY_KEYWORD_RULES.find((r) => r.priority === 'alta' && casa(r));
  if (alta) {
    if (PRIORITY_RANK.alta > PRIORITY_RANK[prioridade]) prioridade = 'alta';
    return { prioridade, motivo: alta.reason };
  }

  const baixa = PRIORITY_KEYWORD_RULES.find((r) => r.priority === 'baixa' && casa(r));
  if (baixa && PRIORITY_RANK[prioridade] <= PRIORITY_RANK.media) {
    return { prioridade: 'baixa', motivo: baixa.reason };
  }

  return { prioridade, motivo: `prioridade-base da categoria ${categoria ?? 'Outros'}` };
}

function ausente(valor) {
  const s = String(valor ?? '').trim();
  return s.length < 2 || ENCHIMENTOS.has(normalize(s));
}

/**
 * Confere se os três dados obrigatórios (local, equipamento e descrição) foram realmente informados.
 * Devolve { ok, missing, value }.
 */
export function validateTicketInput(entrada) {
  const missing = ['local', 'equipamento', 'descricao'].filter((campo) => ausente(entrada?.[campo]));
  return {
    ok: missing.length === 0,
    missing,
    value: {
      categoria: CATEGORIES.includes(entrada?.categoria) ? entrada.categoria : 'Outros',
      local: truncate(String(entrada?.local ?? '').trim(), 200),
      equipamento: truncate(String(entrada?.equipamento ?? '').trim(), 200),
      descricao: truncate(String(entrada?.descricao ?? '').trim(), 1000),
    },
  };
}

/**
 * Valida, calcula a prioridade pelas regras e GRAVA o chamado no banco.
 * É o único lugar que cria chamados de conversa: tanto o registro imediato quanto a confirmação passam por aqui.
 * Se o banco falhar, o erro sobe para quem chamou tratar.
 */
export async function registrarChamado({ repo, phone, dados }) {
  const v = validateTicketInput(dados);
  if (!v.ok) return { ok: false, missing: v.missing };

  const { prioridade, motivo } = suggestPriority(v.value);
  const chamado = await repo.createTicket({ phone, ...v.value, prioridade, motivoPrioridade: motivo });
  return { ok: true, chamado };
}

/** "Entendi! … Está correto?": a pergunta de confirmação, montada pelo SISTEMA a partir dos dados do rascunho. */
export function formatDraftPrompt(dados) {
  return [
    'Entendi! Vou abrir um chamado de manutenção.',
    'Preciso apenas confirmar:',
    '',
    `📍 Local: ${dados.local}`,
    `⚙️ Equipamento: ${dados.equipamento}`,
    '',
    'Está correto? Responda *sim* para registrar, ou me diga o que corrigir.',
  ].join('\n');
}

/** A confirmação enviada ao solicitante. É montada pelo SISTEMA, só depois de gravar no banco. */
export function formatConfirmation(chamado) {
  return [
    '✅ *Seu chamado foi registrado com sucesso!*',
    `Protocolo: *${chamado.protocol}*`,
    '',
    'Para acompanhar, envie: *status* seguido do protocolo.',
  ].join('\n');
}

/** Os dados de um chamado em formato seguro para mostrar à IA (sem o telefone). */
export function ticketForAi(chamado) {
  return {
    protocolo: chamado.protocol,
    categoria: chamado.category,
    prioridade: PRIORITY_LABELS[chamado.priority] ?? chamado.priority,
    situacao: STATUS_LABELS[chamado.status] ?? chamado.status,
    local: chamado.location,
    equipamento: chamado.equipment,
    descricao: truncate(chamado.description, 300),
    aberto_em: new Date(chamado.createdAt).toISOString(),
    atualizado_em: new Date(chamado.updatedAt).toISOString(),
  };
}

import { CATEGORIES } from '../config/business-rules.js';
import { extractProtocol, registrarChamado, validateTicketInput, ticketForAi } from './ticket.service.js';

/**
 * As "ferramentas" que a IA pode pedir para o sistema executar.
 * A IA NÃO grava nada sozinha: ela pede ("quero abrir um chamado com estes dados") e o NOSSO código decide,
 * valida e grava. Por isso a IA nunca consegue ultrapassar as regras.
 */
export const TOOL_DEFINITIONS = [
  {
    type: 'function',
    name: 'abrir_chamado',
    description:
      'Pede a abertura de um chamado de manutenção. Chame SOMENTE quando a pessoa já informou local, equipamento e descrição. ' +
      'Nunca preencha campos com suposições.',
    strict: true,
    parameters: {
      type: 'object',
      properties: {
        categoria: { type: 'string', enum: CATEGORIES, description: 'Categoria que melhor descreve a ocorrência.' },
        local: { type: 'string', description: 'Local exato informado pela pessoa (ex.: "Quarto 305", "Sala de reuniões, 3º andar").' },
        equipamento: { type: 'string', description: 'Equipamento ou item afetado (ex.: "ar-condicionado").' },
        descricao: { type: 'string', description: 'Descrição objetiva do problema, nas palavras da pessoa.' },
      },
      required: ['categoria', 'local', 'equipamento', 'descricao'],
      additionalProperties: false,
    },
  },
  {
    type: 'function',
    name: 'consultar_chamado',
    description:
      'Consulta a situação de chamados da PRÓPRIA pessoa. Informe o protocolo (MNT-AAAA-NNNN) ou null para listar os últimos.',
    strict: true,
    parameters: {
      type: 'object',
      properties: { protocolo: { type: ['string', 'null'], description: 'Protocolo informado pela pessoa, ou null.' } },
      required: ['protocolo'],
      additionalProperties: false,
    },
  },
];

/**
 * O "caderno" de UMA rodada de conversa: o que realmente aconteceu enquanto a IA trabalhava.
 * É com ele que o sistema confere se a IA está falando a verdade (veja o guard.service.js).
 */
export function createTurnState() {
  return {
    tickets: [], // chamados que FORAM gravados nesta rodada
    rascunho: null, // dados de um chamado aguardando a confirmação da pessoa (ainda NÃO gravado)
    protocolosConhecidos: new Set(), // protocolos verificados no banco
    consultouChamado: false,
    falhaPersistencia: false, // tentamos gravar e o banco falhou
    get chamadosCriados() {
      return this.tickets.length;
    },
  };
}

/**
 * Executa as ferramentas.
 * IMPORTANTE: o telefone da pessoa vem do CONTEXTO do servidor, nunca dos argumentos que a IA enviou.
 * Assim a IA não consegue abrir nem consultar chamados em nome de outra pessoa.
 *
 * confirmarAntes = true: "abrir_chamado" NÃO grava; guarda um rascunho e o sistema pergunta à pessoa "Está correto?".
 */
export function createToolExecutor({ repo, logger, confirmarAntes = false }) {
  const ferramentas = {
    async abrir_chamado(args, { phone, turn }) {
      const v = validateTicketInput(args);
      if (!v.ok) {
        return {
          ok: false,
          erro: 'campos_faltando',
          faltando: v.missing,
          instrucao: 'Pergunte à pessoa apenas os dados que faltam. Não invente.',
        };
      }

      if (confirmarAntes) {
        turn.rascunho = v.value;
        return {
          ok: true,
          aguardando_confirmacao: true,
          instrucao: 'O chamado AINDA NÃO foi registrado. O sistema vai pedir a confirmação da pessoa; não escreva mais nada sobre isso.',
        };
      }

      // A IA pediu o mesmo chamado duas vezes na mesma rodada? Não duplica.
      const repetido = turn.tickets.find(
        (t) => t.location.toLowerCase() === v.value.local.toLowerCase() && t.equipment.toLowerCase() === v.value.equipamento.toLowerCase(),
      );
      if (repetido) return { ok: true, protocolo: repetido.protocol, ja_existia: true };

      try {
        const { chamado } = await registrarChamado({ repo, phone, dados: v.value }); // prioridade pelas REGRAS, não pela IA
        turn.tickets.push(chamado);
        turn.protocolosConhecidos.add(chamado.protocol.toUpperCase());
        return { ok: true, protocolo: chamado.protocol, prioridade_sugerida: chamado.priority };
      } catch (erro) {
        logger.error({ err: erro }, 'Falha ao gravar o chamado');
        turn.falhaPersistencia = true;
        return {
          ok: false,
          erro: 'falha_persistencia',
          instrucao: 'NÃO diga que o chamado foi registrado. Informe que houve uma falha temporária e peça para tentar de novo em alguns minutos.',
        };
      }
    },

    async consultar_chamado(args, { phone, turn }) {
      let chamados;
      if (args.protocolo) {
        const protocolo = extractProtocol(args.protocolo);
        if (!protocolo) {
          return { ok: true, encontrado: false, observacao: 'Protocolo em formato inválido. O formato correto é MNT-AAAA-NNNN.' };
        }
        const chamado = await repo.getTicketForRequester(protocolo, phone); // só devolve se for DESTA pessoa
        chamados = chamado ? [chamado] : [];
      } else {
        chamados = await repo.listTicketsByRequester(phone, 3);
      }

      if (chamados.length === 0) {
        // A mesma resposta para "não existe" e "é de outra pessoa": ninguém descobre protocolos alheios.
        return { ok: true, encontrado: false, observacao: 'Nenhum chamado encontrado para este número.' };
      }

      turn.consultouChamado = true;
      chamados.forEach((c) => turn.protocolosConhecidos.add(c.protocol.toUpperCase()));
      return { ok: true, encontrado: true, chamados: chamados.map(ticketForAi) };
    },
  };

  async function execute(nome, args, contexto) {
    const ferramenta = ferramentas[nome];
    if (!ferramenta) return { ok: false, erro: 'ferramenta_desconhecida' };
    try {
      return await ferramenta(args ?? {}, contexto);
    } catch (erro) {
      logger.error({ err: erro, ferramenta: nome }, 'Falha ao executar a ferramenta');
      return { ok: false, erro: 'falha_interna' };
    }
  }

  return { execute };
}

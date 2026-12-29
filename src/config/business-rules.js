/**
 * Regras parametrizadas da empresa.
 * A IA NUNCA decide a prioridade: ela só informa a categoria e a descrição.
 * A prioridade é sugerida pelo sistema, com base nas regras abaixo.
 *
 * Como escrever uma palavra-chave (nas listas "keywords"):
 *  - Pode ter acento e hífen: o sistema normaliza antes de comparar.
 *  - Uma palavra cobre as variações que COMEÇAM igual: "quebrad" encontra quebrada, quebrado, quebradas.
 *  - Com "+", todas as partes precisam aparecer (em qualquer ordem e distância):
 *    "porta + não abre" encontra "a porta da sala 3 não abre".
 */

export const CATEGORIES = ['Elétrica', 'Hidráulica', 'Climatização', 'Civil', 'Equipamentos', 'Outros'];

export const PRIORITIES = ['baixa', 'media', 'alta', 'critica'];
export const PRIORITY_RANK = { baixa: 0, media: 1, alta: 2, critica: 3 };
export const PRIORITY_LABELS = { baixa: 'Baixa', media: 'Média', alta: 'Alta', critica: 'Crítica' };

export const STATUSES = ['aberto', 'em_andamento', 'aguardando', 'concluido', 'cancelado'];
export const STATUS_LABELS = {
  aberto: 'Aberto',
  em_andamento: 'Em andamento',
  aguardando: 'Aguardando peça/terceiro',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

/** Prioridade de partida, conforme a categoria. */
export const BASE_PRIORITY_BY_CATEGORY = {
  Elétrica: 'media',
  Hidráulica: 'media',
  Climatização: 'media',
  Civil: 'baixa',
  Equipamentos: 'alta',
  Outros: 'baixa',
};

/** Palavras que sobem ("alta") ou descem ("baixa") a prioridade. */
export const PRIORITY_KEYWORD_RULES = [
  {
    priority: 'alta',
    reason: 'indício de interrupção de serviço, vazamento ativo ou risco ao patrimônio',
    keywords: [
      // essenciais
      'vazamento', 'vazando', 'sem energia', 'queda de energia', 'disjuntor', 'desarmando', 'entupid',
      'transbord', 'elevador parado', 'elevador quebrado', 'gerador', 'bomba', 'sem água',
      'infiltração', 'sala de servidor', 'inoperante',

      // portas, janelas e fechaduras
      'fechadura + quebrad',
      'porta + quebrad', 'porta + emperrad', 'porta + trancad', 'porta + travad',
      'porta + não abre', 'porta + não fecha', 'porta + não tranca', 'porta + não trava',
      'janela + quebrad', 'janela + emperrad', 'janela + trancad', 'janela + travad',
      'janela + não abre', 'janela + não fecha', 'janela + não tranca', 'janela + não trava',

      // teto e forro
      'teto + caindo', 'teto + desabando', 'teto + desabou', 'teto + quebrad', 'teto + furad',
      'teto + caiu', 'teto + buraco', 'teto + goteira',
      'forro pvc', // cobre quebrado, furado, caindo, com goteira…

      // ar-condicionado
      'ar condicionado + quebrad', 'ar condicionado + vazamento', 'ar condicionado + goteira',
      'ar condicionado + pingando', 'ar condicionado + não funciona', 'ar condicionado + não liga',
      'ar condicionado + não esfria', 'ar condicionado + não aquece',

      // a confirmar com a equipe
      'cama + quebrad',
    ],
  },
  {
    priority: 'baixa',
    reason: 'demanda estética ou sem impacto operacional',
    keywords: ['pintura', 'riscado', 'estetic', 'descascando', 'troca de lâmpada', 'lâmpada queimada', 'telefone'],
  },
];

/**
 * Situações de emergência. Se qualquer palavra aparecer, o sistema:
 * orienta a pessoa a se afastar, indica 193/192, abre chamado CRÍTICO e avisa a equipe.
 * Isso acontece ANTES da IA, sem depender dela.
 *
 * Em caso de dúvida, o sistema prefere um alarme falso a deixar passar um risco real.
 */
export const EMERGENCY_RULES = [
  {
    type: 'eletrico',
    category: 'Elétrica',
    keywords: [
      // "choque" cobre: levei choque, dando choque, dá choque, senti um choque, choque na tomada...
      // (também dispara em "choque térmico": preferimos um alarme falso a deixar passar um risco real)
      'choque', 'eletrocut', 'eletrocuss',
      'fio exposto', 'fios expostos', 'fio descascado', 'faisca', 'faiscando', 'curto circuito', 'curto-circuito',
      'cheiro de queimado', 'tomada derretida', 'tomada queimando', 'quadro de luz pegando fogo',
      'agua no quadro', 'agua caindo no quadro',
    ],
  },
  {
    type: 'fogo',
    category: 'Outros',
    keywords: ['incendio', 'pegando fogo', 'pegou fogo', 'fogo', 'chamas', 'fumaca'],
  },
  {
    type: 'gas',
    category: 'Outros',
    // "+" = todas as partes, em qualquer ordem: "cheiro + gas" pega "estou sentindo um cheiro forte de gás"
    keywords: ['cheiro + gas', 'vazamento + gas', 'vazando + gas', 'gas + vazando', 'gas + escapando'],
  },
  {
    type: 'vida',
    category: 'Outros',
    keywords: [
      'risco de vida', 'pessoa ferida', 'alguem ferido', 'ferido', 'ferida', 'desmaiou', 'desmaiado',
      'preso no elevador', 'presa no elevador', 'presos no elevador', 'presas no elevador', 'pessoa presa',
      'desabamento', 'desabando', 'teto desabou', 'produto quimico vazando', 'vazamento quimico',
    ],
  },
];

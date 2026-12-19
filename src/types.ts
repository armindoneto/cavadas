export interface Categoria {
  id: string
  nome: string
  criadoEm: string
}

export interface Fornecedor {
  id: string
  nome: string
  categoriaId: string
  criadoEm: string
}

export interface Conta {
  id: string
  fornecedorId: string
  /** Valor em reais */
  valor: number
  /** Data de vencimento no formato YYYY-MM-DD */
  vencimento: string
  descricao?: string
  pago: boolean
  /** Data do pagamento no formato YYYY-MM-DD */
  dataPagamento?: string | null
  /** Preenchido quando a conta foi paga por outra pessoa */
  pagoPor?: string | null
  /** Conta mensal: modelo que gerou esta conta e o mês a que ela se refere (YYYY-MM) */
  recorrenciaId?: string | null
  competencia?: string | null
  /** Valor e/ou vencimento estimados (conta mensal variável), aguardando confirmação */
  aConfirmar?: boolean
  /** Conta parcelada: grupo, número desta parcela e total de parcelas */
  parcelamentoId?: string | null
  parcela?: number | null
  totalParcelas?: number | null
  criadoEm: string
}

/** Modelo de conta que se repete todo mês */
export interface Recorrencia {
  id: string
  fornecedorId: string
  descricao?: string
  /** Valor fixo, ou valor aproximado quando valorVariavel */
  valor: number
  valorVariavel: boolean
  /** Dia do vencimento (1–31; meses mais curtos usam o último dia) */
  diaVencimento: number
  vencimentoVariavel: boolean
  /** Primeiro mês (YYYY-MM) */
  inicio: string
  /** Último mês (YYYY-MM); vazio = sem fim */
  fim?: string | null
  /** Meses em que a conta foi excluída e não deve ser recriada */
  mesesPulados: string[]
  criadoEm: string
}

export type NovaRecorrencia = Omit<Recorrencia, 'id' | 'criadoEm' | 'mesesPulados'>

export interface NovoParcelamento {
  fornecedorId: string
  descricao?: string
  valorParcela: number
  totalParcelas: number
  /** Vencimento da 1ª parcela (YYYY-MM-DD); as demais vencem no mesmo dia dos meses seguintes */
  primeiroVencimento: string
}

export type NovaCategoria = Pick<Categoria, 'nome'>
export type NovoFornecedor = Pick<Fornecedor, 'nome' | 'categoriaId'>
export type NovaConta = Pick<Conta, 'fornecedorId' | 'valor' | 'vencimento' | 'descricao'> &
  Partial<Pick<Conta, 'recorrenciaId' | 'competencia' | 'aConfirmar' | 'parcelamentoId' | 'parcela' | 'totalParcelas'>>

/* ---------- Escala ---------- */

/** Categoria do funcionário: sem senha, só aparecem os da categoria "funcionario" */
export type CategoriaFuncionario = 'funcionario' | 'administrador'

export interface Funcionario {
  id: string
  nome: string
  cargo?: string
  categoria: CategoriaFuncionario
  ativo: boolean
  criadoEm: string
}

/**
 * Período em que o funcionário não pode trabalhar.
 * Vale para cada dia entre dataInicio e dataFim (inclusive; sem dataFim = sem data para terminar).
 * Com diasSemana, vale só nesses dias da semana (repetição semanal).
 * Se diaInteiro for false, vale só entre horaInicio e horaFim desses dias.
 */
export interface Indisponibilidade {
  id: string
  funcionarioId: string
  dataInicio: string // YYYY-MM-DD
  dataFim: string | null // YYYY-MM-DD; null = sem data para terminar
  /** Repetição semanal: dias da semana em que vale (0 = domingo … 6 = sábado) */
  diasSemana?: number[] | null
  diaInteiro: boolean
  horaInicio?: string | null // HH:MM
  horaFim?: string | null // HH:MM
  motivo?: string
  criadoEm: string
}

/** Turno escalado de um funcionário em um dia (intervalo contínuo). */
export interface Turno {
  id: string
  funcionarioId: string
  data: string // YYYY-MM-DD
  horaInicio: string // HH:MM
  horaFim: string // HH:MM
  criadoEm: string
}

/** Horário de funcionamento de um dia (horas cheias) */
export interface HorarioDia {
  aberto: boolean
  /** Hora de abertura (0–23) */
  abertura: number
  /** Hora de fechamento (1–24) */
  fechamento: number
}

/** Data com horário diferente do normal (feriado, véspera, evento…) */
export interface HorarioEspecial extends HorarioDia {
  id: string
  data: string // YYYY-MM-DD
  descricao: string
}

export interface ConfigEscala {
  /** Horário normal de cada dia da semana (0 = domingo … 6 = sábado) */
  semana: Record<number, HorarioDia>
  /** Datas com horário especial; têm prioridade sobre o horário da semana */
  especiais: HorarioEspecial[]
  /** Mínimo usado nas horas sem valor próprio */
  minimoPadrao: number
  /** Mínimo de funcionários para cada hora (chave = hora, 0–23) */
  minimos: Record<number, number>
}

export type NovoFuncionario = Pick<Funcionario, 'nome' | 'cargo' | 'ativo'> & { categoria?: CategoriaFuncionario }
export type NovaIndisponibilidade = Omit<Indisponibilidade, 'id' | 'criadoEm'>

/* ---------- Anotações ---------- */

/** Chamado do Help Desk (a conversa fica em NotaMensagem) */
export interface Nota {
  id: string
  titulo: string
  /** Texto da versão antiga (bloco de notas); hoje vira a 1ª mensagem do chamado */
  texto?: string
  /** Marcada como resolvida (finalizada) */
  resolvida?: boolean
  resolvidaEm?: string | null
  /** Fixada no topo da lista */
  fixada?: boolean
  /** Arquivado (só o desenvolvedor vê e arquiva) */
  arquivada?: boolean
  arquivadaEm?: string | null
  criadoEm: string
  /** Última atividade (nova mensagem, título...) */
  atualizadoEm: string
}

/** Mensagem da conversa de um chamado */
export interface NotaMensagem {
  id: string
  notaId: string
  texto: string
  /** Quem enviou: Administração ou Desenvolvedor (definido pelo banco, conforme a senha usada) */
  autor: 'admin' | 'dev'
  criadoEm: string
}

/** Texto das notas de atualização (só o desenvolvedor edita) */
export interface NotasAtualizacao {
  texto: string
  atualizadoEm: string | null
}

/* ---------- Controle ---------- */

/** Encomenda de produto (menu Encomendas) */
export interface Encomenda {
  id: string
  produto: string
  dataEntrega: string // YYYY-MM-DD
  horaEntrega?: string | null // HH:MM
  valor: number
  clienteNome: string
  clienteTelefone?: string | null
  clienteEmail?: string | null
  /** Sinal (pré-pagamento) recebido */
  sinalPago: boolean
  /** Valor total pago */
  pago: boolean
  prazoPagamento?: string | null // YYYY-MM-DD
  observacao?: string | null
  entregue: boolean
  entregueEm?: string | null
  criadoEm: string
}

export type NovaEncomenda = Omit<Encomenda, 'id' | 'criadoEm' | 'entregue' | 'entregueEm'>

/** Saldo do menu Caixa: caixa (dinheiro) ou conta (máquina e pix) */
export type OrigemCaixa = 'caixa' | 'conta'

/** Caixa e conta de um dia (menu Caixa) */
export interface CaixaDia {
  id: string
  data: string // YYYY-MM-DD
  /** Só quando ajustado à mão (ou no primeiro dia); vazio = valor final do dia anterior */
  valorInicial: number | null
  /** Valor inicial da conta, só quando ajustado à mão (ou no primeiro dia) */
  valorInicialConta: number | null
  /** Vendas do dia, informadas no fechamento */
  vendasDinheiro: number
  vendasMaquina: number
  pixDireto: number
  pixMaquina: number
  /** Quando o caixa foi fechado (vazio = aberto) */
  fechadoEm: string | null
  atualizadoEm: string
}

/** Retirada de dinheiro do caixa */
export interface CaixaRetirada {
  id: string
  data: string // YYYY-MM-DD
  valor: number
  descricao?: string | null
  /** De onde sai o dinheiro */
  origem: OrigemCaixa
  /** Transferência para o outro saldo (caixa → conta ou conta → caixa) */
  transferencia: boolean
  criadoEm: string
}

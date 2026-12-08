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
  criadoEm: string
}

export type NovaCategoria = Pick<Categoria, 'nome'>
export type NovoFornecedor = Pick<Fornecedor, 'nome' | 'categoriaId'>
export type NovaConta = Pick<Conta, 'fornecedorId' | 'valor' | 'vencimento' | 'descricao'>

/* ---------- Escala ---------- */

export interface Funcionario {
  id: string
  nome: string
  cargo?: string
  ativo: boolean
  criadoEm: string
}

/**
 * Período em que o funcionário não pode trabalhar.
 * Vale para cada dia entre dataInicio e dataFim (inclusive).
 * Se diaInteiro for false, vale só entre horaInicio e horaFim desses dias.
 */
export interface Indisponibilidade {
  id: string
  funcionarioId: string
  dataInicio: string // YYYY-MM-DD
  dataFim: string // YYYY-MM-DD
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

export type NovoFuncionario = Pick<Funcionario, 'nome' | 'cargo' | 'ativo'>
export type NovaIndisponibilidade = Omit<Indisponibilidade, 'id' | 'criadoEm'>

/* ---------- Anotações ---------- */

export interface Nota {
  id: string
  titulo: string
  texto: string
  /** Marcada como resolvida (finalizada) */
  resolvida?: boolean
  resolvidaEm?: string | null
  /** Fixada no topo da lista (destaque amarelo) */
  fixada?: boolean
  criadoEm: string
  atualizadoEm: string
}

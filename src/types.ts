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
  criadoEm: string
}

export type NovaCategoria = Pick<Categoria, 'nome'>
export type NovoFornecedor = Pick<Fornecedor, 'nome' | 'categoriaId'>
export type NovaConta = Pick<Conta, 'fornecedorId' | 'valor' | 'vencimento' | 'descricao'>

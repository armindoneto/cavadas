import type {
  Categoria,
  Conta,
  Fornecedor,
  NovaCategoria,
  NovaConta,
  NovoFornecedor,
} from '../types'

/**
 * Contrato de acesso a dados.
 * Hoje é implementado com localStorage (localRepository.ts).
 * Para migrar ao Supabase, basta criar outra implementação desta interface
 * e trocá-la em src/data/index.ts — as telas não precisam mudar.
 */
export interface DataRepository {
  listarCategorias(): Promise<Categoria[]>
  criarCategoria(dados: NovaCategoria): Promise<Categoria>

  listarFornecedores(): Promise<Fornecedor[]>
  criarFornecedor(dados: NovoFornecedor): Promise<Fornecedor>
  atualizarFornecedor(id: string, dados: Partial<NovoFornecedor>): Promise<Fornecedor>
  removerFornecedor(id: string): Promise<void>

  listarContas(): Promise<Conta[]>
  criarConta(dados: NovaConta): Promise<Conta>
  atualizarConta(id: string, dados: Partial<Omit<Conta, 'id' | 'criadoEm'>>): Promise<Conta>
  removerConta(id: string): Promise<void>
}

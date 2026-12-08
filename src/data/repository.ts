import type {
  Categoria,
  ConfigEscala,
  Funcionario,
  Nota,
  Indisponibilidade,
  NovaIndisponibilidade,
  NovoFuncionario,
  Turno,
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
export interface FinanceiroRepository {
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

export interface EscalaRepository {
  listarFuncionarios(): Promise<Funcionario[]>
  criarFuncionario(dados: NovoFuncionario): Promise<Funcionario>
  atualizarFuncionario(id: string, dados: Partial<NovoFuncionario>): Promise<Funcionario>
  removerFuncionario(id: string): Promise<void>

  listarIndisponibilidades(): Promise<Indisponibilidade[]>
  criarIndisponibilidade(dados: NovaIndisponibilidade): Promise<Indisponibilidade>
  atualizarIndisponibilidade(id: string, dados: Partial<NovaIndisponibilidade>): Promise<Indisponibilidade>
  removerIndisponibilidade(id: string): Promise<void>

  listarTurnos(): Promise<Turno[]>
  /** Substitui os turnos do funcionário no dia pelos intervalos informados. */
  definirTurnosDoDia(
    funcionarioId: string,
    data: string,
    intervalos: { horaInicio: string; horaFim: string }[],
  ): Promise<void>

  obterConfigEscala(): Promise<ConfigEscala>
  salvarConfigEscala(config: ConfigEscala): Promise<ConfigEscala>
}

export interface NotasRepository {
  listarNotas(): Promise<Nota[]>
  /** Cria (sem id) ou atualiza (com id) uma nota */
  salvarNota(dados: Pick<Nota, 'titulo' | 'texto'> & { id?: string }): Promise<Nota>
  removerNota(id: string): Promise<void>
  /** Marca ou desmarca a nota como resolvida */
  marcarNotaResolvida(id: string, resolvida: boolean): Promise<Nota>
}

export type DataRepository = FinanceiroRepository & EscalaRepository & NotasRepository

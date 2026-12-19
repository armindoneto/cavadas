import type {
  Categoria,
  ConfigEscala,
  CaixaDia,
  CaixaRetirada,
  Encomenda,
  Funcionario,
  NovaEncomenda,
  HorarioDia,
  HorarioEspecial,
  Nota,
  NotaMensagem,
  NotasAtualizacao,
  Indisponibilidade,
  NovaIndisponibilidade,
  NovoFuncionario,
  NovoParcelamento,
  NovaRecorrencia,
  Recorrencia,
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
  /** Exclui a conta. Se for de uma conta mensal, aquele mês não é recriado. */
  removerConta(id: string): Promise<void>

  /* Contas mensais (recorrentes) */
  listarRecorrencias(): Promise<Recorrencia[]>
  criarRecorrencia(dados: NovaRecorrencia): Promise<Recorrencia>
  /**
   * Atualiza o modelo. Contas não pagas fora do novo período são removidas.
   * Com aplicarDesde (YYYY-MM), as contas não pagas já criadas a partir desse mês também são atualizadas.
   */
  atualizarRecorrencia(id: string, dados: Partial<NovaRecorrencia>, aplicarDesde?: string): Promise<Recorrencia>
  /** Exclui o modelo e as contas dele ainda não pagas a partir do mês informado (as demais ficam). */
  removerRecorrencia(id: string, removerAbertasDesde: string): Promise<void>
  /** Cria as contas mensais que faltam nos meses informados. Devolve quantas criou. */
  gerarContasRecorrentes(meses: string[]): Promise<number>

  /* Contas parceladas */
  criarParcelamento(dados: NovoParcelamento): Promise<Conta[]>
  /** Exclui as parcelas não pagas a partir do número informado */
  removerParcelasDesde(parcelamentoId: string, parcela: number): Promise<void>
  /** Muda o valor das parcelas não pagas posteriores à informada */
  atualizarValorParcelasSeguintes(parcelamentoId: string, parcela: number, valor: number): Promise<void>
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
  /**
   * Substitui todos os turnos do funcionário no dia pelos intervalos informados.
   * Use só quando a intenção é trocar o dia inteiro (copiar dia, limpar dia).
   */
  definirTurnosDoDia(
    funcionarioId: string,
    data: string,
    intervalos: { horaInicio: string; horaFim: string }[],
  ): Promise<void>
  /**
   * Aplica só a mudança (horas a adicionar/remover) sobre o que está salvo AGORA,
   * para não desfazer alterações feitas em outra aba ou aparelho.
   */
  alterarHorasDoDia(funcionarioId: string, data: string, mudanca: { adicionar?: number[]; remover?: number[] }): Promise<void>

  /** Segundas-feiras (YYYY-MM-DD) que iniciam as semanas liberadas para os usuários sem senha */
  listarSemanasLiberadas(): Promise<string[]>
  /** Libera ou bloqueia a semana que começa na segunda-feira informada */
  definirSemanaLiberada(segunda: string, liberada: boolean): Promise<void>

  obterConfigEscala(): Promise<ConfigEscala>
  // A configuração é gravada por partes, só o que mudou (evita sobrescrever outra aba).
  /** Atualiza o horário apenas dos dias da semana informados (0 = domingo … 6 = sábado). */
  atualizarHorarioSemana(dias: Record<number, HorarioDia>): Promise<void>
  /** Atualiza o mínimo apenas das horas informadas. */
  atualizarMinimos(horas: Record<number, number>): Promise<void>
  /** Cria ou altera uma data especial (substitui outra que esteja na mesma data). */
  salvarHorarioEspecial(especial: HorarioEspecial): Promise<void>
  /** Adiciona várias datas especiais, ignorando datas que já tenham horário especial. */
  adicionarHorariosEspeciais(especiais: HorarioEspecial[]): Promise<void>
  removerHorarioEspecial(id: string): Promise<void>
}

export interface NotasRepository {
  /** Chamados: fixados primeiro, depois abertos e por último os resolvidos */
  listarNotas(): Promise<Nota[]>
  /** Abre um chamado com a primeira mensagem */
  criarChamado(titulo: string, mensagem: string): Promise<Nota>
  renomearNota(id: string, titulo: string): Promise<Nota>
  removerNota(id: string): Promise<void>
  /** Todas as mensagens de todos os chamados, em ordem de envio */
  listarMensagens(): Promise<NotaMensagem[]>
  /**
   * Adiciona uma mensagem ao chamado (e atualiza a última atividade dele).
   * No Supabase o autor vem da sessão; `autor` só é usado no modo local.
   */
  enviarMensagem(notaId: string, texto: string, autor?: 'admin' | 'dev'): Promise<NotaMensagem>
  removerMensagem(id: string): Promise<void>
  obterNotasAtualizacao(): Promise<NotasAtualizacao>
  /** Só o desenvolvedor */
  salvarNotasAtualizacao(texto: string): Promise<void>
  /** Marca ou desmarca a nota como resolvida */
  marcarNotaResolvida(id: string, resolvida: boolean): Promise<Nota>
  /** Fixa ou desafixa a nota no topo da lista */
  marcarNotaFixada(id: string, fixada: boolean): Promise<Nota>
  /** Arquiva ou desarquiva o chamado (só o desenvolvedor) */
  marcarNotaArquivada(id: string, arquivada: boolean): Promise<Nota>
}

export interface ControleRepository {
  listarEncomendas(): Promise<Encomenda[]>
  criarEncomenda(dados: NovaEncomenda): Promise<Encomenda>
  /** Grava só os campos informados */
  atualizarEncomenda(id: string, dados: Partial<Omit<Encomenda, 'id' | 'criadoEm'>>): Promise<Encomenda>
  removerEncomenda(id: string): Promise<void>
  /** Caixa diário */
  listarCaixaDias(): Promise<CaixaDia[]>
  /** Grava só os campos informados do dia (cria o dia se ainda não existir) */
  salvarCaixaDia(data: string, campos: Partial<Omit<CaixaDia, 'id' | 'data' | 'atualizadoEm'>>): Promise<CaixaDia>
  listarRetiradas(): Promise<CaixaRetirada[]>
  criarRetirada(dados: Omit<CaixaRetirada, 'id' | 'criadoEm'>): Promise<CaixaRetirada>
  removerRetirada(id: string): Promise<void>
}

export type DataRepository = FinanceiroRepository & EscalaRepository & NotasRepository & ControleRepository

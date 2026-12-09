import type { Categoria, Conta, Fornecedor, Recorrencia } from '../types'
import { contasAGerar, montarParcelas, recorrenciaCobre, vencimentoNoMes } from '../utils/recorrencia'
import type { FinanceiroRepository } from './repository'

const KEYS = {
  categorias: 'cavadas:categorias',
  fornecedores: 'cavadas:fornecedores',
  contas: 'cavadas:contas',
  recorrencias: 'cavadas:recorrencias',
} as const

export function ler<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T[]) : []
  } catch {
    return []
  }
}

export function gravar<T>(key: string, itens: T[]) {
  localStorage.setItem(key, JSON.stringify(itens))
}

export const agora = () => new Date().toISOString()
export const novoId = () => crypto.randomUUID()

const CATEGORIAS_PADRAO = ['Contas Fixas', 'Gastos Individuais', 'Fornecedor']

// Categorias padrão da primeira versão; removidas na migração se ninguém as usar
const CATEGORIAS_ANTIGAS = ['Farinhas e Grãos', 'Laticínios', 'Embalagens', 'Energia e Água', 'Manutenção']
const CHAVE_MIGRACAO = 'cavadas:categorias-v2'

function garantirCategoriasIniciais() {
  if (localStorage.getItem(CHAVE_MIGRACAO)) return
  const emUso = new Set(ler<Fornecedor>(KEYS.fornecedores).map((f) => f.categoriaId))
  const atuais = ler<Categoria>(KEYS.categorias).filter((c) => !CATEGORIAS_ANTIGAS.includes(c.nome) || emUso.has(c.id))
  const nomes = new Set(atuais.map((c) => c.nome.toLowerCase()))
  const novas = CATEGORIAS_PADRAO.filter((n) => !nomes.has(n.toLowerCase())).map((nome) => ({
    id: novoId(),
    nome,
    criadoEm: agora(),
  }))
  gravar<Categoria>(KEYS.categorias, [...atuais, ...novas])
  localStorage.setItem(CHAVE_MIGRACAO, '1')
}

/**
 * O que muda numa conta mensal ainda não paga quando o modelo é alterado
 * (valor e vencimento só onde ainda são estimados, ou quando passaram a ser fixos).
 */
export function mudancasNaConta(r: Recorrencia, c: Conta): Partial<Conta> {
  const m: Partial<Conta> = { fornecedorId: r.fornecedorId, descricao: r.descricao }
  if (!r.valorVariavel || c.aConfirmar) m.valor = r.valor
  if (!r.vencimentoVariavel || c.aConfirmar) m.vencimento = vencimentoNoMes(r.diaVencimento, c.competencia!)
  if (c.aConfirmar) m.aConfirmar = r.valorVariavel || r.vencimentoVariavel
  return m
}

export const localRepository: FinanceiroRepository = {
  async listarCategorias() {
    garantirCategoriasIniciais()
    return ler<Categoria>(KEYS.categorias).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  },

  async criarCategoria({ nome }) {
    garantirCategoriasIniciais()
    const categorias = ler<Categoria>(KEYS.categorias)
    const nomeLimpo = nome.trim()
    const existente = categorias.find((c) => c.nome.toLowerCase() === nomeLimpo.toLowerCase())
    if (existente) return existente
    const categoria: Categoria = { id: novoId(), nome: nomeLimpo, criadoEm: agora() }
    gravar(KEYS.categorias, [...categorias, categoria])
    return categoria
  },

  async listarFornecedores() {
    return ler<Fornecedor>(KEYS.fornecedores).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  },

  async criarFornecedor({ nome, categoriaId }) {
    const fornecedor: Fornecedor = { id: novoId(), nome: nome.trim(), categoriaId, criadoEm: agora() }
    gravar(KEYS.fornecedores, [...ler<Fornecedor>(KEYS.fornecedores), fornecedor])
    return fornecedor
  },

  async atualizarFornecedor(id, dados) {
    const lista = ler<Fornecedor>(KEYS.fornecedores)
    const idx = lista.findIndex((f) => f.id === id)
    if (idx < 0) throw new Error('Credor não encontrado')
    lista[idx] = { ...lista[idx], ...dados }
    gravar(KEYS.fornecedores, lista)
    return lista[idx]
  },

  async removerFornecedor(id) {
    if (ler<Conta>(KEYS.contas).some((c) => c.fornecedorId === id)) {
      throw new Error('Este credor possui contas lançadas e não pode ser removido.')
    }
    gravar(KEYS.fornecedores, ler<Fornecedor>(KEYS.fornecedores).filter((f) => f.id !== id))
  },

  async listarContas() {
    return ler<Conta>(KEYS.contas).sort((a, b) => a.vencimento.localeCompare(b.vencimento))
  },

  async criarConta(dados) {
    const conta: Conta = {
      id: novoId(),
      ...dados,
      descricao: dados.descricao?.trim() || undefined,
      pago: false,
      dataPagamento: null,
      criadoEm: agora(),
    }
    gravar(KEYS.contas, [...ler<Conta>(KEYS.contas), conta])
    return conta
  },

  async atualizarConta(id, dados) {
    const lista = ler<Conta>(KEYS.contas)
    const idx = lista.findIndex((c) => c.id === id)
    if (idx < 0) throw new Error('Conta não encontrada')
    lista[idx] = { ...lista[idx], ...dados }
    gravar(KEYS.contas, lista)
    return lista[idx]
  },

  async removerConta(id) {
    const conta = ler<Conta>(KEYS.contas).find((c) => c.id === id)
    if (conta?.recorrenciaId && conta.competencia) {
      // Lembra o mês para não recriar a conta mensal
      const recs = ler<Recorrencia>(KEYS.recorrencias)
      gravar(
        KEYS.recorrencias,
        recs.map((r) =>
          r.id === conta.recorrenciaId ? { ...r, mesesPulados: [...new Set([...r.mesesPulados, conta.competencia!])] } : r,
        ),
      )
    }
    gravar(KEYS.contas, ler<Conta>(KEYS.contas).filter((c) => c.id !== id))
  },

  /* ---------- Contas mensais ---------- */

  async listarRecorrencias() {
    return ler<Recorrencia>(KEYS.recorrencias)
  },

  async criarRecorrencia(dados) {
    const r: Recorrencia = { id: novoId(), ...dados, descricao: dados.descricao?.trim() || undefined, mesesPulados: [], criadoEm: agora() }
    gravar(KEYS.recorrencias, [...ler<Recorrencia>(KEYS.recorrencias), r])
    return r
  },

  async atualizarRecorrencia(id, dados, aplicarDesde) {
    const recs = ler<Recorrencia>(KEYS.recorrencias)
    const atual = recs.find((r) => r.id === id)
    if (!atual) throw new Error('Conta mensal não encontrada')
    const r: Recorrencia = { ...atual, ...dados }
    gravar(KEYS.recorrencias, recs.map((x) => (x.id === id ? r : x)))
    const contas = ler<Conta>(KEYS.contas)
      // contas não pagas fora do novo período saem
      .filter((c) => c.recorrenciaId !== id || c.pago || recorrenciaCobre({ ...r, mesesPulados: [] }, c.competencia!))
      .map((c) =>
        c.recorrenciaId === id && !c.pago && aplicarDesde && c.competencia! >= aplicarDesde ? { ...c, ...mudancasNaConta(r, c) } : c,
      )
    gravar(KEYS.contas, contas)
    return r
  },

  async removerRecorrencia(id, removerAbertasDesde) {
    gravar(
      KEYS.contas,
      ler<Conta>(KEYS.contas)
        .filter((c) => !(c.recorrenciaId === id && !c.pago && c.competencia! >= removerAbertasDesde))
        .map((c) => (c.recorrenciaId === id ? { ...c, recorrenciaId: null } : c)),
    )
    gravar(KEYS.recorrencias, ler<Recorrencia>(KEYS.recorrencias).filter((r) => r.id !== id))
  },

  async gerarContasRecorrentes(meses) {
    const contas = ler<Conta>(KEYS.contas)
    const novas = contasAGerar(ler<Recorrencia>(KEYS.recorrencias), contas, meses).map(
      (n): Conta => ({ id: novoId(), ...n, pago: false, dataPagamento: null, criadoEm: agora() }),
    )
    if (novas.length) gravar(KEYS.contas, [...contas, ...novas])
    return novas.length
  },

  /* ---------- Parcelamentos ---------- */

  async criarParcelamento(dados) {
    const parcelas = montarParcelas({ ...dados, descricao: dados.descricao?.trim() || undefined }, novoId()).map(
      (n): Conta => ({ id: novoId(), ...n, pago: false, dataPagamento: null, criadoEm: agora() }),
    )
    gravar(KEYS.contas, [...ler<Conta>(KEYS.contas), ...parcelas])
    return parcelas
  },

  async atualizarValorParcelasSeguintes(parcelamentoId, parcela, valor) {
    gravar(
      KEYS.contas,
      ler<Conta>(KEYS.contas).map((c) =>
        c.parcelamentoId === parcelamentoId && !c.pago && (c.parcela ?? 0) > parcela ? { ...c, valor } : c,
      ),
    )
  },

  async removerParcelasDesde(parcelamentoId, parcela) {
    gravar(
      KEYS.contas,
      ler<Conta>(KEYS.contas).filter((c) => !(c.parcelamentoId === parcelamentoId && !c.pago && (c.parcela ?? 0) >= parcela)),
    )
  },
}

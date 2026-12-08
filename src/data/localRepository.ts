import type { Categoria, Conta, Fornecedor } from '../types'
import type { FinanceiroRepository } from './repository'

const KEYS = {
  categorias: 'cavadas:categorias',
  fornecedores: 'cavadas:fornecedores',
  contas: 'cavadas:contas',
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

const CATEGORIAS_PADRAO = ['Farinhas e Grãos', 'Laticínios', 'Embalagens', 'Energia e Água', 'Manutenção']

function garantirCategoriasIniciais() {
  if (localStorage.getItem(KEYS.categorias) === null) {
    gravar<Categoria>(
      KEYS.categorias,
      CATEGORIAS_PADRAO.map((nome) => ({ id: novoId(), nome, criadoEm: agora() })),
    )
  }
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
    if (idx < 0) throw new Error('Fornecedor não encontrado')
    lista[idx] = { ...lista[idx], ...dados }
    gravar(KEYS.fornecedores, lista)
    return lista[idx]
  },

  async removerFornecedor(id) {
    if (ler<Conta>(KEYS.contas).some((c) => c.fornecedorId === id)) {
      throw new Error('Este fornecedor possui contas lançadas e não pode ser removido.')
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
    gravar(KEYS.contas, ler<Conta>(KEYS.contas).filter((c) => c.id !== id))
  },
}

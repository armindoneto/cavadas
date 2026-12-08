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
    gravar(KEYS.contas, ler<Conta>(KEYS.contas).filter((c) => c.id !== id))
  },
}

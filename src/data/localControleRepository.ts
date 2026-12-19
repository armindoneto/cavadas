import type { CaixaDia, CaixaRetirada, Encomenda } from '../types'
import type { ControleRepository } from './repository'
import { agora, gravar, ler, novoId } from './localRepository'

const CHAVE = 'cavadas:encomendas'
const CHAVE_CAIXA = 'cavadas:caixa-dias'
const SEM_VENDAS = { vendasDinheiro: 0, vendasMaquina: 0, pixDireto: 0, pixMaquina: 0 }
const CHAVE_RETIRADAS = 'cavadas:caixa-retiradas'

const porEntrega = (a: Encomenda, b: Encomenda) =>
  a.dataEntrega.localeCompare(b.dataEntrega) || (a.horaEntrega ?? '99').localeCompare(b.horaEntrega ?? '99')

export const localControleRepository: ControleRepository = {
  async listarEncomendas() {
    return ler<Encomenda>(CHAVE).sort(porEntrega)
  },

  async criarEncomenda(dados) {
    const e: Encomenda = { id: novoId(), ...dados, entregue: false, entregueEm: null, criadoEm: agora() }
    gravar(CHAVE, [...ler<Encomenda>(CHAVE), e])
    return e
  },

  async atualizarEncomenda(id, dados) {
    const lista = ler<Encomenda>(CHAVE)
    const atual = lista.find((e) => e.id === id)
    if (!atual) throw new Error('Encomenda não encontrada')
    const nova = { ...atual, ...dados }
    gravar(CHAVE, lista.map((e) => (e.id === id ? nova : e)))
    return nova
  },

  async removerEncomenda(id) {
    gravar(CHAVE, ler<Encomenda>(CHAVE).filter((e) => e.id !== id))
  },

  async listarCaixaDias() {
    return ler<CaixaDia>(CHAVE_CAIXA).map((d) => ({ ...d, valorInicialConta: d.valorInicialConta ?? null })).sort((a, b) => a.data.localeCompare(b.data))
  },
  async salvarCaixaDia(data, campos) {
    const lista = ler<CaixaDia>(CHAVE_CAIXA)
    const atual = lista.find((d) => d.data === data)
    const base: CaixaDia = atual ?? { id: novoId(), data, valorInicial: null, valorInicialConta: null, ...SEM_VENDAS, fechadoEm: null, atualizadoEm: '' }
    const dia: CaixaDia = { ...base, ...campos, atualizadoEm: agora() }
    gravar(CHAVE_CAIXA, atual ? lista.map((d) => (d.data === data ? dia : d)) : [...lista, dia])
    return dia
  },
  async listarRetiradas() {
    return ler<CaixaRetirada>(CHAVE_RETIRADAS).map((r) => ({ ...r, origem: r.origem ?? 'caixa', transferencia: !!r.transferencia })).sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm.localeCompare(b.criadoEm))
  },
  async criarRetirada(dados) {
    const r: CaixaRetirada = { id: novoId(), ...dados, transferencia: !!dados.transferencia, descricao: dados.descricao?.trim() || null, criadoEm: agora() }
    gravar(CHAVE_RETIRADAS, [...ler<CaixaRetirada>(CHAVE_RETIRADAS), r])
    return r
  },
  async removerRetirada(id) {
    gravar(CHAVE_RETIRADAS, ler<CaixaRetirada>(CHAVE_RETIRADAS).filter((r) => r.id !== id))
  },
}

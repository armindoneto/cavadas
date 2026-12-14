import type { Encomenda } from '../types'
import type { ControleRepository } from './repository'
import { agora, gravar, ler, novoId } from './localRepository'

const CHAVE = 'cavadas:encomendas'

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
}

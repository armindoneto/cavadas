import type { Nota } from '../types'
import type { NotasRepository } from './repository'
import { agora, gravar, ler, novoId } from './localRepository'

const CHAVE = 'cavadas:notas'

/** Fixadas primeiro; depois, as alteradas mais recentemente */
export function ordenarNotas(notas: Nota[]): Nota[] {
  return [...notas].sort((a, b) => Number(!!b.fixada) - Number(!!a.fixada) || b.atualizadoEm.localeCompare(a.atualizadoEm))
}

export const localNotasRepository: NotasRepository = {
  async listarNotas() {
    return ordenarNotas(ler<Nota>(CHAVE))
  },

  async salvarNota({ id, titulo, texto }) {
    const lista = ler<Nota>(CHAVE)
    const existente = id ? lista.find((n) => n.id === id) : undefined
    const nota: Nota = existente
      ? { ...existente, titulo: titulo.trim(), texto, atualizadoEm: agora() }
      : { id: novoId(), titulo: titulo.trim(), texto, criadoEm: agora(), atualizadoEm: agora() }
    gravar(CHAVE, existente ? lista.map((n) => (n.id === nota.id ? nota : n)) : [...lista, nota])
    return nota
  },

  async marcarNotaResolvida(id, resolvida) {
    const lista = ler<Nota>(CHAVE)
    const nota = lista.find((n) => n.id === id)
    if (!nota) throw new Error('Nota não encontrada')
    const atualizada: Nota = { ...nota, resolvida, resolvidaEm: resolvida ? agora() : null }
    gravar(CHAVE, lista.map((n) => (n.id === id ? atualizada : n)))
    return atualizada
  },

  async marcarNotaFixada(id, fixada) {
    const lista = ler<Nota>(CHAVE)
    const nota = lista.find((n) => n.id === id)
    if (!nota) throw new Error('Nota não encontrada')
    const atualizada: Nota = { ...nota, fixada }
    gravar(CHAVE, lista.map((n) => (n.id === id ? atualizada : n)))
    return atualizada
  },

  async removerNota(id) {
    gravar(CHAVE, ler<Nota>(CHAVE).filter((n) => n.id !== id))
  },
}

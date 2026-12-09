import type { Nota, NotaMensagem } from '../types'
import type { NotasRepository } from './repository'
import { agora, gravar, ler, novoId } from './localRepository'

const CHAVE = 'cavadas:notas'
const CHAVE_MSG = 'cavadas:notas-mensagens'

/** Fixados primeiro; depois os abertos e, no final, os resolvidos; dentro de cada grupo, atividade mais recente primeiro */
export function ordenarNotas(notas: Nota[]): Nota[] {
  return [...notas].sort(
    (a, b) =>
      Number(!!b.fixada) - Number(!!a.fixada) ||
      Number(!!a.resolvida) - Number(!!b.resolvida) ||
      b.atualizadoEm.localeCompare(a.atualizadoEm),
  )
}

function alterarNota(id: string, f: (n: Nota) => Nota): Nota {
  const lista = ler<Nota>(CHAVE)
  const nota = lista.find((n) => n.id === id)
  if (!nota) throw new Error('Chamado não encontrado')
  const atualizada = f(nota)
  gravar(CHAVE, lista.map((n) => (n.id === id ? atualizada : n)))
  return atualizada
}

/** Notas da versão antiga: o texto vira a primeira mensagem */
function migrarTextos() {
  const notas = ler<Nota>(CHAVE)
  const comTexto = notas.filter((n) => n.texto?.trim())
  if (!comTexto.length) return
  const novas: NotaMensagem[] = comTexto.map((n) => ({ id: novoId(), notaId: n.id, texto: n.texto!, criadoEm: n.criadoEm }))
  gravar(CHAVE_MSG, [...ler<NotaMensagem>(CHAVE_MSG), ...novas])
  gravar(CHAVE, notas.map((n) => ({ ...n, texto: '' })))
}

export const localNotasRepository: NotasRepository = {
  async listarNotas() {
    migrarTextos()
    return ordenarNotas(ler<Nota>(CHAVE))
  },

  async criarChamado(titulo, mensagem) {
    const nota: Nota = { id: novoId(), titulo: titulo.trim(), texto: '', criadoEm: agora(), atualizadoEm: agora() }
    gravar(CHAVE, [...ler<Nota>(CHAVE), nota])
    if (mensagem.trim()) await this.enviarMensagem(nota.id, mensagem)
    return nota
  },

  async renomearNota(id, titulo) {
    return alterarNota(id, (n) => ({ ...n, titulo: titulo.trim(), atualizadoEm: agora() }))
  },

  async marcarNotaResolvida(id, resolvida) {
    return alterarNota(id, (n) => ({ ...n, resolvida, resolvidaEm: resolvida ? agora() : null }))
  },

  async marcarNotaFixada(id, fixada) {
    return alterarNota(id, (n) => ({ ...n, fixada }))
  },

  async removerNota(id) {
    gravar(CHAVE, ler<Nota>(CHAVE).filter((n) => n.id !== id))
    gravar(CHAVE_MSG, ler<NotaMensagem>(CHAVE_MSG).filter((m) => m.notaId !== id))
  },

  async listarMensagens() {
    migrarTextos()
    return ler<NotaMensagem>(CHAVE_MSG).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm))
  },

  async enviarMensagem(notaId, texto) {
    const msg: NotaMensagem = { id: novoId(), notaId, texto: texto.trim(), criadoEm: agora() }
    gravar(CHAVE_MSG, [...ler<NotaMensagem>(CHAVE_MSG), msg])
    alterarNota(notaId, (n) => ({ ...n, atualizadoEm: msg.criadoEm }))
    return msg
  },

  async removerMensagem(id) {
    gravar(CHAVE_MSG, ler<NotaMensagem>(CHAVE_MSG).filter((m) => m.id !== id))
  },
}

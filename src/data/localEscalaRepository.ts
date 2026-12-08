import type { ConfigEscala, Funcionario, Indisponibilidade, Turno } from '../types'
import type { EscalaRepository } from './repository'
import { agora, gravar, ler, novoId } from './localRepository'

const KEYS = {
  funcionarios: 'cavadas:funcionarios',
  indisponibilidades: 'cavadas:indisponibilidades',
  turnos: 'cavadas:turnos',
  config: 'cavadas:config-escala',
} as const

export const CONFIG_PADRAO: ConfigEscala = { abertura: 6, fechamento: 21, minimoPadrao: 2, minimos: {} }

function atualizar<T extends { id: string }>(key: string, id: string, dados: Partial<T>): T {
  const lista = ler<T>(key)
  const idx = lista.findIndex((i) => i.id === id)
  if (idx < 0) throw new Error('Registro não encontrado')
  lista[idx] = { ...lista[idx], ...dados }
  gravar(key, lista)
  return lista[idx]
}

export const localEscalaRepository: EscalaRepository = {
  async listarFuncionarios() {
    return ler<Funcionario>(KEYS.funcionarios).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  },

  async criarFuncionario(dados) {
    const f: Funcionario = {
      id: novoId(),
      nome: dados.nome.trim(),
      cargo: dados.cargo?.trim() || undefined,
      ativo: dados.ativo,
      criadoEm: agora(),
    }
    gravar(KEYS.funcionarios, [...ler<Funcionario>(KEYS.funcionarios), f])
    return f
  },

  async atualizarFuncionario(id, dados) {
    return atualizar<Funcionario>(KEYS.funcionarios, id, dados)
  },

  async removerFuncionario(id) {
    gravar(KEYS.funcionarios, ler<Funcionario>(KEYS.funcionarios).filter((f) => f.id !== id))
    gravar(KEYS.turnos, ler<Turno>(KEYS.turnos).filter((t) => t.funcionarioId !== id))
    gravar(
      KEYS.indisponibilidades,
      ler<Indisponibilidade>(KEYS.indisponibilidades).filter((i) => i.funcionarioId !== id),
    )
  },

  async listarIndisponibilidades() {
    return ler<Indisponibilidade>(KEYS.indisponibilidades).sort((a, b) => a.dataInicio.localeCompare(b.dataInicio))
  },

  async criarIndisponibilidade(dados) {
    const i: Indisponibilidade = { id: novoId(), ...dados, criadoEm: agora() }
    gravar(KEYS.indisponibilidades, [...ler<Indisponibilidade>(KEYS.indisponibilidades), i])
    return i
  },

  async atualizarIndisponibilidade(id, dados) {
    return atualizar<Indisponibilidade>(KEYS.indisponibilidades, id, dados)
  },

  async removerIndisponibilidade(id) {
    gravar(KEYS.indisponibilidades, ler<Indisponibilidade>(KEYS.indisponibilidades).filter((i) => i.id !== id))
  },

  async listarTurnos() {
    return ler<Turno>(KEYS.turnos)
  },

  async definirTurnosDoDia(funcionarioId, data, intervalos) {
    const outros = ler<Turno>(KEYS.turnos).filter((t) => !(t.funcionarioId === funcionarioId && t.data === data))
    const novos: Turno[] = intervalos.map((iv) => ({ id: novoId(), funcionarioId, data, ...iv, criadoEm: agora() }))
    gravar(KEYS.turnos, [...outros, ...novos])
  },

  async obterConfigEscala() {
    const raw = localStorage.getItem(KEYS.config)
    if (!raw) return CONFIG_PADRAO
    const salvo = JSON.parse(raw) as Partial<ConfigEscala> & { minimoPorHora?: number }
    // Compatibilidade com a versão que tinha um mínimo único
    const minimoPadrao = salvo.minimoPadrao ?? salvo.minimoPorHora ?? CONFIG_PADRAO.minimoPadrao
    return {
      abertura: salvo.abertura ?? CONFIG_PADRAO.abertura,
      fechamento: salvo.fechamento ?? CONFIG_PADRAO.fechamento,
      minimoPadrao,
      minimos: salvo.minimos ?? {},
    }
  },

  async salvarConfigEscala(config) {
    localStorage.setItem(KEYS.config, JSON.stringify(config))
    return config
  },
}

import type { ConfigEscala, Funcionario, HorarioDia, Indisponibilidade, Turno } from '../types'
import type { EscalaRepository } from './repository'
import { agora, gravar, ler, novoId } from './localRepository'

const KEYS = {
  funcionarios: 'cavadas:funcionarios',
  indisponibilidades: 'cavadas:indisponibilidades',
  turnos: 'cavadas:turnos',
  config: 'cavadas:config-escala',
} as const

const semanaIgual = (h: HorarioDia): Record<number, HorarioDia> =>
  Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, { ...h }]))

export const CONFIG_PADRAO: ConfigEscala = {
  semana: semanaIgual({ aberto: true, abertura: 6, fechamento: 21 }),
  especiais: [],
  minimoPadrao: 2,
  minimos: {},
}

function atualizar<T extends { id: string }>(key: string, id: string, dados: Partial<T>): T {
  const lista = ler<T>(key)
  const idx = lista.findIndex((i) => i.id === id)
  if (idx < 0) throw new Error('Registro não encontrado')
  lista[idx] = { ...lista[idx], ...dados }
  gravar(key, lista)
  return lista[idx]
}

/** Converte uma configuração salva (inclusive de versões antigas) para o formato atual. */
export function normalizarConfig(
  salvo: Partial<ConfigEscala> & { minimoPorHora?: number; abertura?: number; fechamento?: number },
): ConfigEscala {
  // Compatibilidade com versões anteriores (horário único e mínimo único)
  const semana =
    salvo.semana ??
    semanaIgual({
      aberto: true,
      abertura: salvo.abertura ?? 6,
      fechamento: salvo.fechamento ?? 21,
    })
  return {
    semana,
    especiais: salvo.especiais ?? [],
    minimoPadrao: salvo.minimoPadrao ?? salvo.minimoPorHora ?? CONFIG_PADRAO.minimoPadrao,
    minimos: salvo.minimos ?? {},
  }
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
    return raw ? normalizarConfig(JSON.parse(raw)) : CONFIG_PADRAO
  },

  async salvarConfigEscala(config) {
    localStorage.setItem(KEYS.config, JSON.stringify(config))
    return config
  },
}

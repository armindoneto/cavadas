import type { ConfigEscala, Funcionario, HorarioDia, Indisponibilidade, Turno } from '../types'
import { deslocarDia, horasEscaladas, horasParaIntervalos } from '../utils/escala'
import { parseData } from '../utils/format'
import type { EscalaRepository } from './repository'
import { agora, gravar, ler, novoId } from './localRepository'

const KEYS = {
  funcionarios: 'cavadas:funcionarios',
  indisponibilidades: 'cavadas:indisponibilidades',
  turnos: 'cavadas:turnos',
  config: 'cavadas:config-escala',
  semanasLiberadas: 'cavadas:semanas-liberadas',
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

function lerConfigLocal(): ConfigEscala {
  const raw = localStorage.getItem(KEYS.config)
  return raw ? normalizarConfig(JSON.parse(raw)) : CONFIG_PADRAO
}

function gravarConfigLocal(config: ConfigEscala) {
  localStorage.setItem(KEYS.config, JSON.stringify(config))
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
    return ler<Funcionario>(KEYS.funcionarios).map((f) => ({ ...f, categoria: f.categoria ?? 'funcionario' })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  },

  async criarFuncionario(dados) {
    const f: Funcionario = {
      id: novoId(),
      nome: dados.nome.trim(),
      cargo: dados.cargo?.trim() || undefined,
      categoria: dados.categoria ?? 'funcionario',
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

  async alterarHorasDoDia(funcionarioId, data, { adicionar = [], remover = [] }) {
    const horas = horasEscaladas(ler<Turno>(KEYS.turnos), funcionarioId, data) // estado salvo agora
    adicionar.forEach((h) => horas.add(h))
    remover.forEach((h) => horas.delete(h))
    await this.definirTurnosDoDia(funcionarioId, data, horasParaIntervalos(horas))
  },

  async listarSemanasLiberadas() {
    // Versão anterior guardava o domingo de cada semana: converte para a segunda seguinte
    const salvas = ler<string>(KEYS.semanasLiberadas)
    const convertidas = [...new Set(salvas.map((d) => (parseData(d).getDay() === 0 ? deslocarDia(d, 1) : d)))]
    if (convertidas.join() !== salvas.join()) gravar(KEYS.semanasLiberadas, convertidas)
    return convertidas
  },

  async definirSemanaLiberada(segunda, liberada) {
    const atuais = ler<string>(KEYS.semanasLiberadas).filter((d) => d !== segunda)
    gravar(KEYS.semanasLiberadas, liberada ? [...atuais, segunda] : atuais)
  },

  async obterConfigEscala() {
    return lerConfigLocal()
  },

  // Cada operação relê a configuração salva e altera só a sua parte
  async atualizarHorarioSemana(dias) {
    const c = lerConfigLocal()
    gravarConfigLocal({ ...c, semana: { ...c.semana, ...dias } })
  },

  async atualizarMinimos(horas) {
    const c = lerConfigLocal()
    gravarConfigLocal({ ...c, minimos: { ...c.minimos, ...horas } })
  },

  async salvarHorarioEspecial(especial) {
    const c = lerConfigLocal()
    const outros = c.especiais.filter((e) => e.id !== especial.id && e.data !== especial.data)
    gravarConfigLocal({ ...c, especiais: [...outros, especial] })
  },

  async adicionarHorariosEspeciais(novos) {
    const c = lerConfigLocal()
    const datas = new Set(c.especiais.map((e) => e.data))
    gravarConfigLocal({ ...c, especiais: [...c.especiais, ...novos.filter((n) => !datas.has(n.data))] })
  },

  async removerHorarioEspecial(id) {
    const c = lerConfigLocal()
    gravarConfigLocal({ ...c, especiais: c.especiais.filter((e) => e.id !== id) })
  },
}

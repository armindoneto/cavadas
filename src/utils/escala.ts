import type { ConfigEscala, Funcionario, HorarioDia, HorarioEspecial, Indisponibilidade, Turno } from '../types'
import { paraISO, parseData } from './format'

/** "HH:MM" → minutos desde 00:00 */
export function minutos(hm: string): number {
  const [h, m] = hm.split(':').map(Number)
  return h * 60 + (m || 0)
}

export const horaTexto = (h: number) => `${String(h).padStart(2, '0')}:00`
export const horaCurta = (h: number) => `${String(h).padStart(2, '0')}h`

/** Horário de funcionamento da data: especial (feriado etc.) ou o do dia da semana */
export function horarioDoDia(config: ConfigEscala, data: string): HorarioDia & { especial?: HorarioEspecial } {
  const especial = config.especiais.find((e) => e.data === data)
  if (especial) return { ...especial, especial }
  return config.semana[parseData(data).getDay()]
}

/** Horas de funcionamento da data: [abertura, ..., fechamento - 1]; vazio se fechado */
export function horasDoDia(config: ConfigEscala, data: string): number[] {
  const h = horarioDoDia(config, data)
  const horas: number[] = []
  if (h.aberto) for (let i = h.abertura; i < h.fechamento; i++) horas.push(i)
  return horas
}

/** Faixa que cobre todos os horários configurados (para o mínimo por hora e visões de semana) */
export function faixaGeral(config: ConfigEscala): number[] {
  const abertos = [...Object.values(config.semana), ...config.especiais].filter((h) => h.aberto)
  if (!abertos.length) return []
  const ini = Math.min(...abertos.map((h) => h.abertura))
  const fim = Math.max(...abertos.map((h) => h.fechamento))
  return Array.from({ length: fim - ini }, (_, i) => ini + i)
}

export const textoHorario = (h: HorarioDia) => (h.aberto ? `${horaTexto(h.abertura)} – ${horaTexto(h.fechamento)}` : 'Fechado')

/** Mínimo de funcionários exigido em uma hora */
export function minimoNaHora(config: ConfigEscala, hora: number): number {
  return config.minimos[hora] ?? config.minimoPadrao
}

/** Indisponibilidades de um funcionário que valem para a data. */
export function indisponibilidadesNoDia(lista: Indisponibilidade[], funcionarioId: string, data: string) {
  const diaSemana = parseData(data).getDay()
  return lista.filter(
    (i) =>
      i.funcionarioId === funcionarioId &&
      i.dataInicio <= data &&
      (!i.dataFim || data <= i.dataFim) &&
      (!i.diasSemana?.length || i.diasSemana.includes(diaSemana)),
  )
}

/** A indisponibilidade cobre (mesmo que parcialmente) a hora [h, h+1)? */
export function cobreHora(i: Indisponibilidade, hora: number): boolean {
  if (i.diaInteiro) return true
  if (!i.horaInicio || !i.horaFim) return true
  const ini = minutos(i.horaInicio)
  const fim = minutos(i.horaFim)
  return ini < (hora + 1) * 60 && fim > hora * 60
}

export function indisponivelNaHora(lista: Indisponibilidade[], funcionarioId: string, data: string, hora: number) {
  return indisponibilidadesNoDia(lista, funcionarioId, data).some((i) => cobreHora(i, hora))
}

/** Conjunto de horas cheias em que o funcionário está escalado no dia. */
export function horasEscaladas(turnos: Turno[], funcionarioId: string, data: string): Set<number> {
  const horas = new Set<number>()
  turnos
    .filter((t) => t.funcionarioId === funcionarioId && t.data === data)
    .forEach((t) => {
      for (let m = minutos(t.horaInicio); m < minutos(t.horaFim); m += 60) horas.add(Math.floor(m / 60))
    })
  return horas
}

/** Converte horas soltas em intervalos contínuos: [6,7,8,12] → 06:00–09:00, 12:00–13:00 */
export function horasParaIntervalos(horas: Iterable<number>) {
  const ordenadas = [...new Set(horas)].sort((a, b) => a - b)
  const intervalos: { horaInicio: string; horaFim: string }[] = []
  let inicio: number | null = null
  let anterior = -2
  for (const h of ordenadas) {
    if (h !== anterior + 1) {
      if (inicio !== null) intervalos.push({ horaInicio: horaTexto(inicio), horaFim: horaTexto(anterior + 1) })
      inicio = h
    }
    anterior = h
  }
  if (inicio !== null) intervalos.push({ horaInicio: horaTexto(inicio), horaFim: horaTexto(anterior + 1) })
  return intervalos
}

export interface CoberturaHora {
  hora: number
  escalados: number
  disponiveis: number
  minimo: number
  falta: number
}

/** Quantos estão escalados e quantos estariam disponíveis em cada hora do dia. */
export function coberturaDoDia(
  data: string,
  funcionarios: Funcionario[],
  turnos: Turno[],
  indisponibilidades: Indisponibilidade[],
  config: ConfigEscala,
): CoberturaHora[] {
  const ativos = funcionarios.filter((f) => f.ativo)
  const escalas = new Map(ativos.map((f) => [f.id, horasEscaladas(turnos, f.id, data)]))
  return horasDoDia(config, data).map((hora) => {
    let escalados = 0
    let disponiveis = 0
    for (const f of ativos) {
      const indisponivel = indisponivelNaHora(indisponibilidades, f.id, data, hora)
      if (!indisponivel) disponiveis++
      if (escalas.get(f.id)!.has(hora) && !indisponivel) escalados++
    }
    const minimo = minimoNaHora(config, hora)
    return { hora, escalados, disponiveis, minimo, falta: Math.max(0, minimo - escalados) }
  })
}

export function deslocarDia(data: string, dias: number): string {
  const d = parseData(data)
  d.setDate(d.getDate() + dias)
  return paraISO(d)
}

/** Segunda-feira da semana da data (as semanas vão de segunda a domingo) */
export function inicioDaSemana(data: string): string {
  const dia = (parseData(data).getDay() + 6) % 7 // segunda = 0 … domingo = 6
  return deslocarDia(data, -dia)
}

export function nomeDiaSemana(data: string, formato: 'long' | 'short' = 'long'): string {
  const t = parseData(data).toLocaleDateString('pt-BR', { weekday: formato })
  return t.charAt(0).toUpperCase() + t.slice(1).replace('.', '')
}

export function descreverIndisponibilidade(i: Indisponibilidade): string {
  const fmt = (d: string) => parseData(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  const horas = i.diaInteiro ? 'dia inteiro' : `${i.horaInicio}–${i.horaFim}`
  if (i.diasSemana?.length) {
    const periodo = i.dataFim ? `de ${fmt(i.dataInicio)} a ${fmt(i.dataFim)}` : `desde ${fmt(i.dataInicio)}`
    return `Toda ${listaDiasSemana(i.diasSemana)} · ${horas} · ${periodo}`
  }
  const dias = !i.dataFim ? `desde ${fmt(i.dataInicio)}` : i.dataInicio === i.dataFim ? fmt(i.dataInicio) : `${fmt(i.dataInicio)} a ${fmt(i.dataFim)}`
  return `${dias} · ${horas}`
}

export const DIAS_SEMANA_CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

/** [1, 3] → "seg e qua" (em ordem de segunda a domingo) */
export function listaDiasSemana(dias: number[]): string {
  const nomes = [1, 2, 3, 4, 5, 6, 0].filter((d) => dias.includes(d)).map((d) => DIAS_SEMANA_CURTO[d])
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0] ?? ''
}

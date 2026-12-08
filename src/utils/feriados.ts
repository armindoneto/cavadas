import { paraISO } from './format'

export interface FeriadoSugerido {
  data: string
  descricao: string
  /** Pré-selecionado na importação */
  marcado: boolean
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher) */
function pascoa(ano: number): Date {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(ano, mes - 1, dia)
}

function somarDias(d: Date, dias: number): string {
  const n = new Date(d)
  n.setDate(n.getDate() + dias)
  return paraISO(n)
}

/** Feriados nacionais, pontos facultativos comuns e vésperas de um ano. */
export function feriadosDoAno(ano: number): FeriadoSugerido[] {
  const p = pascoa(ano)
  const fixo = (mm: string, dd: string) => `${ano}-${mm}-${dd}`
  return [
    { data: fixo('01', '01'), descricao: 'Confraternização Universal', marcado: true },
    { data: somarDias(p, -48), descricao: 'Carnaval (segunda)', marcado: true },
    { data: somarDias(p, -47), descricao: 'Carnaval (terça)', marcado: true },
    { data: somarDias(p, -2), descricao: 'Sexta-feira Santa', marcado: true },
    { data: somarDias(p, 0), descricao: 'Páscoa', marcado: false },
    { data: fixo('04', '21'), descricao: 'Tiradentes', marcado: true },
    { data: fixo('05', '01'), descricao: 'Dia do Trabalho', marcado: true },
    { data: somarDias(p, 60), descricao: 'Corpus Christi', marcado: true },
    { data: fixo('09', '07'), descricao: 'Independência do Brasil', marcado: true },
    { data: fixo('10', '12'), descricao: 'Nossa Senhora Aparecida', marcado: true },
    { data: fixo('11', '02'), descricao: 'Finados', marcado: true },
    { data: fixo('11', '15'), descricao: 'Proclamação da República', marcado: true },
    { data: fixo('11', '20'), descricao: 'Dia da Consciência Negra', marcado: true },
    { data: fixo('12', '24'), descricao: 'Véspera de Natal', marcado: false },
    { data: fixo('12', '25'), descricao: 'Natal', marcado: true },
    { data: fixo('12', '31'), descricao: 'Véspera de Ano Novo', marcado: false },
  ].sort((a, b) => a.data.localeCompare(b.data))
}

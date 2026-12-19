import type { CaixaDia, CaixaRetirada } from '../types'

export interface ResumoCaixa {
  data: string
  inicial: number | null
  /** De onde veio o valor inicial */
  origemInicial: 'ajuste' | 'anterior' | null
  /** Último dia anterior fechado (cujo valor final vira o inicial deste) */
  diaAnterior: string | null
  finalAnterior: number | null
  retiradas: CaixaRetirada[]
  totalRetiradas: number
  final: number | null
  /** Quanto entrou no caixa no dia: final − inicial + retiradas */
  entrou: number | null
}

const centavos = (v: number) => Math.round(v * 100) / 100

/**
 * Resumo do caixa de um dia. O valor inicial é o ajustado à mão para o dia; se não houver,
 * é o valor final do último dia anterior que foi fechado.
 */
export function resumoCaixa(dias: CaixaDia[], retiradas: CaixaRetirada[], data: string): ResumoCaixa {
  const dia = dias.find((d) => d.data === data)
  const anterior = dias
    .filter((d) => d.data < data && d.valorFinal !== null)
    .reduce<CaixaDia | null>((m, d) => (!m || d.data > m.data ? d : m), null)
  const ajustado = dia?.valorInicial ?? null
  const inicial = ajustado ?? anterior?.valorFinal ?? null
  const doDia = retiradas.filter((r) => r.data === data)
  const totalRetiradas = centavos(doDia.reduce((s, r) => s + r.valor, 0))
  const final = dia?.valorFinal ?? null
  return {
    data,
    inicial,
    origemInicial: ajustado !== null ? 'ajuste' : anterior ? 'anterior' : null,
    diaAnterior: anterior?.data ?? null,
    finalAnterior: anterior?.valorFinal ?? null,
    retiradas: doDia,
    totalRetiradas,
    final,
    entrou: final !== null && inicial !== null ? centavos(final - inicial + totalRetiradas) : null,
  }
}

/** Dias com algum lançamento de caixa (valor ou retirada) no mês YYYY-MM, do mais recente ao mais antigo */
export function diasComCaixa(dias: CaixaDia[], retiradas: CaixaRetirada[], mes: string): string[] {
  const set = new Set<string>()
  dias.forEach((d) => d.data.startsWith(mes) && (d.valorFinal !== null || d.valorInicial !== null) && set.add(d.data))
  retiradas.forEach((r) => r.data.startsWith(mes) && set.add(r.data))
  return [...set].sort().reverse()
}

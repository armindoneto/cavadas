import type { CaixaDia, CaixaRetirada } from '../types'

export interface ResumoCaixa {
  data: string
  inicial: number | null
  /** De onde veio o valor inicial */
  origemInicial: 'ajuste' | 'anterior' | null
  /** Último dia anterior fechado (cujo fechamento vira o inicial deste) */
  diaAnterior: string | null
  fechamentoAnterior: number | null
  retiradas: CaixaRetirada[]
  totalRetiradas: number
  vendas: { dinheiro: number; maquina: number; pixDireto: number; pixMaquina: number }
  totalVendas: number
  fechado: boolean
  /** inicial + vendas − retiradas (só com o caixa fechado) */
  fechamento: number | null
}

const centavos = (v: number) => Math.round(v * 100) / 100

export const somaVendas = (v: { dinheiro: number; maquina: number; pixDireto: number; pixMaquina: number }) =>
  centavos(v.dinheiro + v.maquina + v.pixDireto + v.pixMaquina)

/** Fechamento = valor inicial + vendas (dinheiro, máquina, pix direto, pix na máquina) − retiradas */
export const calcularFechamento = (inicial: number, totalVendas: number, totalRetiradas: number) =>
  centavos(inicial + totalVendas - totalRetiradas)

/**
 * Resumo do caixa de um dia. O valor inicial é o ajustado à mão para o dia; se não houver,
 * é o fechamento do último dia anterior que foi fechado (calculado em cadeia, dia a dia).
 */
export function resumoCaixa(dias: CaixaDia[], retiradas: CaixaRetirada[], data: string): ResumoCaixa {
  const ordenados = [...dias].filter((d) => d.data <= data).sort((a, b) => a.data.localeCompare(b.data))
  let anterior: { data: string; fechamento: number } | null = null
  let resumo: ResumoCaixa | null = null
  for (const dia of ordenados) {
    const doDia = retiradas.filter((r) => r.data === dia.data)
    const totalRetiradas = centavos(doDia.reduce((s, r) => s + r.valor, 0))
    const vendas = { dinheiro: dia.vendasDinheiro, maquina: dia.vendasMaquina, pixDireto: dia.pixDireto, pixMaquina: dia.pixMaquina }
    const totalVendas = somaVendas(vendas)
    const inicial = dia.valorInicial ?? anterior?.fechamento ?? null
    const fechado = !!dia.fechadoEm
    const r: ResumoCaixa = {
      data: dia.data,
      inicial,
      origemInicial: dia.valorInicial !== null ? 'ajuste' : anterior ? 'anterior' : null,
      diaAnterior: anterior?.data ?? null,
      fechamentoAnterior: anterior?.fechamento ?? null,
      retiradas: doDia,
      totalRetiradas,
      vendas,
      totalVendas,
      fechado,
      fechamento: fechado && inicial !== null ? calcularFechamento(inicial, totalVendas, totalRetiradas) : null,
    }
    if (dia.data === data) resumo = r
    else if (r.fechamento !== null) anterior = { data: dia.data, fechamento: r.fechamento }
  }
  if (resumo) return resumo
  // Dia ainda sem registro (pode ter só retiradas)
  const doDia = retiradas.filter((r) => r.data === data)
  return {
    data,
    inicial: anterior?.fechamento ?? null,
    origemInicial: anterior ? 'anterior' : null,
    diaAnterior: anterior?.data ?? null,
    fechamentoAnterior: anterior?.fechamento ?? null,
    retiradas: doDia,
    totalRetiradas: centavos(doDia.reduce((s, r) => s + r.valor, 0)),
    vendas: { dinheiro: 0, maquina: 0, pixDireto: 0, pixMaquina: 0 },
    totalVendas: 0,
    fechado: false,
    fechamento: null,
  }
}

/** Dias com algum lançamento de caixa no mês YYYY-MM, do mais recente ao mais antigo */
export function diasComCaixa(dias: CaixaDia[], retiradas: CaixaRetirada[], mes: string): string[] {
  const set = new Set<string>()
  dias.forEach((d) => d.data.startsWith(mes) && (d.fechadoEm || d.valorInicial !== null) && set.add(d.data))
  retiradas.forEach((r) => r.data.startsWith(mes) && set.add(r.data))
  return [...set].sort().reverse()
}

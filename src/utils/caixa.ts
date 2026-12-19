import type { CaixaDia, CaixaRetirada, OrigemCaixa } from '../types'

/** Movimento de um dos dois saldos (caixa ou conta) num dia */
export interface SaldoDia {
  inicial: number | null
  /** De onde veio o valor inicial */
  origemInicial: 'ajuste' | 'anterior' | null
  /** Fechamento do último dia anterior fechado (vira o inicial deste) */
  fechamentoAnterior: number | null
  /** Vendas que entram neste saldo (caixa: dinheiro; conta: máquina + pix) */
  vendas: number
  /** Retiradas que saem deste saldo (sem contar transferências) */
  retiradas: number
  /** Transferido para o outro saldo */
  transfSaida: number
  /** Recebido do outro saldo */
  transfEntrada: number
  /** inicial + vendas − retiradas − transferido + recebido (só com o dia fechado) */
  fechamento: number | null
}

export interface ResumoCaixa {
  data: string
  /** Último dia anterior fechado */
  diaAnterior: string | null
  vendas: { dinheiro: number; maquina: number; pixDireto: number; pixMaquina: number }
  retiradas: CaixaRetirada[]
  fechado: boolean
  caixa: SaldoDia
  conta: SaldoDia
}

export const OUTRO: Record<OrigemCaixa, OrigemCaixa> = { caixa: 'conta', conta: 'caixa' }
export const NOME_SALDO: Record<OrigemCaixa, string> = { caixa: 'Caixa', conta: 'Conta' }

const centavos = (v: number) => Math.round(v * 100) / 100
const soma = (lista: CaixaRetirada[]) => centavos(lista.reduce((s, r) => s + r.valor, 0))

/** Fechamento de um saldo: inicial + vendas − retiradas − transferido + recebido */
export const calcularFechamento = (s: Pick<SaldoDia, 'vendas' | 'retiradas' | 'transfSaida' | 'transfEntrada'>, inicial: number) =>
  centavos(inicial + s.vendas - s.retiradas - s.transfSaida + s.transfEntrada)

export const vendasConta = (v: ResumoCaixa['vendas']) => centavos(v.maquina + v.pixDireto + v.pixMaquina)

function saldo(
  qual: OrigemCaixa,
  ajuste: number | null,
  anterior: number | null,
  vendas: number,
  doDia: CaixaRetirada[],
  fechado: boolean,
): SaldoDia {
  const inicial = ajuste ?? anterior
  const s = {
    inicial,
    origemInicial: ajuste !== null ? ('ajuste' as const) : anterior !== null ? ('anterior' as const) : null,
    fechamentoAnterior: anterior,
    vendas,
    retiradas: soma(doDia.filter((r) => r.origem === qual && !r.transferencia)),
    transfSaida: soma(doDia.filter((r) => r.origem === qual && r.transferencia)),
    transfEntrada: soma(doDia.filter((r) => r.origem === OUTRO[qual] && r.transferencia)),
    fechamento: null as number | null,
  }
  if (fechado && inicial !== null) s.fechamento = calcularFechamento(s, inicial)
  return s
}

const SEM_VENDAS = { dinheiro: 0, maquina: 0, pixDireto: 0, pixMaquina: 0 }

/**
 * Resumo do dia para o caixa e a conta. O valor inicial de cada um é o ajustado à mão para o dia;
 * se não houver, é o fechamento do último dia anterior fechado (calculado em cadeia, dia a dia).
 */
export function resumoCaixa(dias: CaixaDia[], retiradas: CaixaRetirada[], data: string): ResumoCaixa {
  const ordenados = dias.filter((d) => d.data < data).sort((a, b) => a.data.localeCompare(b.data))
  let anterior: { data: string; caixa: number | null; conta: number | null } | null = null
  const montar = (d: string, dia: CaixaDia | undefined): ResumoCaixa => {
    const doDia = retiradas.filter((r) => r.data === d)
    const vendas = dia
      ? { dinheiro: dia.vendasDinheiro, maquina: dia.vendasMaquina, pixDireto: dia.pixDireto, pixMaquina: dia.pixMaquina }
      : SEM_VENDAS
    const fechado = !!dia?.fechadoEm
    return {
      data: d,
      diaAnterior: anterior?.data ?? null,
      vendas,
      retiradas: doDia,
      fechado,
      caixa: saldo('caixa', dia?.valorInicial ?? null, anterior?.caixa ?? null, centavos(vendas.dinheiro), doDia, fechado),
      conta: saldo('conta', dia?.valorInicialConta ?? null, anterior?.conta ?? null, vendasConta(vendas), doDia, fechado),
    }
  }
  for (const dia of ordenados) {
    const r = montar(dia.data, dia)
    if (r.fechado) anterior = { data: dia.data, caixa: r.caixa.fechamento, conta: r.conta.fechamento }
  }
  return montar(data, dias.find((d) => d.data === data))
}

/** Dias com algum lançamento no mês YYYY-MM, do mais recente ao mais antigo */
export function diasComCaixa(dias: CaixaDia[], retiradas: CaixaRetirada[], mes: string): string[] {
  const set = new Set<string>()
  dias.forEach(
    (d) => d.data.startsWith(mes) && (d.fechadoEm || d.valorInicial !== null || d.valorInicialConta !== null) && set.add(d.data),
  )
  retiradas.forEach((r) => r.data.startsWith(mes) && set.add(r.data))
  return [...set].sort().reverse()
}

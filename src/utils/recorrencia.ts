import type { Conta, NovaConta, NovoParcelamento, Recorrencia } from '../types'
import { deslocarMes } from './format'

/** Data de vencimento no mês, usando o último dia quando o mês é mais curto (ex.: dia 31 em fevereiro). */
export function vencimentoNoMes(dia: number, mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  const ultimo = new Date(a, m, 0).getDate()
  return `${mes}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`
}

/** A conta mensal vale para este mês? */
export function recorrenciaCobre(r: Recorrencia, mes: string): boolean {
  return r.inicio <= mes && (!r.fim || mes <= r.fim) && !r.mesesPulados.includes(mes)
}

/** Monta a conta do mês a partir do modelo. Valor variável: usa o último valor confirmado. */
export function contaDoMes(r: Recorrencia, mes: string, contas: Conta[]): NovaConta {
  let valor = r.valor
  if (r.valorVariavel) {
    const confirmadas = contas
      .filter((c) => c.recorrenciaId === r.id && !c.aConfirmar && c.competencia && c.competencia < mes)
      .sort((a, b) => (b.competencia ?? '').localeCompare(a.competencia ?? ''))
    if (confirmadas[0]) valor = confirmadas[0].valor
  }
  return {
    fornecedorId: r.fornecedorId,
    descricao: r.descricao,
    valor,
    vencimento: vencimentoNoMes(r.diaVencimento, mes),
    recorrenciaId: r.id,
    competencia: mes,
    aConfirmar: r.valorVariavel || r.vencimentoVariavel,
  }
}

/** Contas mensais que ainda faltam criar nos meses informados. */
export function contasAGerar(recorrencias: Recorrencia[], contas: Conta[], meses: string[]): NovaConta[] {
  const existentes = new Set(contas.filter((c) => c.recorrenciaId).map((c) => `${c.recorrenciaId}|${c.competencia}`))
  const novas: NovaConta[] = []
  for (const mes of meses)
    for (const r of recorrencias)
      if (recorrenciaCobre(r, mes) && !existentes.has(`${r.id}|${mes}`)) novas.push(contaDoMes(r, mes, contas))
  return novas
}

/** Parcelas de um parcelamento: uma por mês, no mesmo dia da primeira. */
export function montarParcelas(p: NovoParcelamento, parcelamentoId: string): NovaConta[] {
  const dia = Number(p.primeiroVencimento.slice(8, 10))
  const mes1 = p.primeiroVencimento.slice(0, 7)
  return Array.from({ length: p.totalParcelas }, (_, i) => ({
    fornecedorId: p.fornecedorId,
    descricao: p.descricao,
    valor: p.valorParcela,
    vencimento: vencimentoNoMes(dia, deslocarMes(mes1, i)),
    parcelamentoId,
    parcela: i + 1,
    totalParcelas: p.totalParcelas,
  }))
}

export const nomeMesCurto = (mes: string) => {
  const [a, m] = mes.split('-').map(Number)
  return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '')
}

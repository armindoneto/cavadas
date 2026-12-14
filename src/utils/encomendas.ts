import type { Encomenda } from '../types'
import { hojeISO } from './format'
import { diasAteVencimento } from './status'

export type PrazoEntrega = 'entregue' | 'atrasada' | 'hoje' | 'amanha' | 'dois-dias' | 'futura'

/** Situação da entrega pelo prazo (destaque faltando 2 dias, 1 dia e no dia) */
export function prazoEntrega(e: Encomenda, hoje = hojeISO()): PrazoEntrega {
  if (e.entregue) return 'entregue'
  const dias = diasAteVencimento(e.dataEntrega, hoje)
  if (dias < 0) return 'atrasada'
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'amanha'
  if (dias === 2) return 'dois-dias'
  return 'futura'
}

export const ROTULO_PRAZO: Record<PrazoEntrega, string> = {
  entregue: 'Entregue',
  atrasada: 'Atrasada',
  hoje: 'Entrega hoje',
  amanha: 'Entrega amanhã',
  'dois-dias': 'Entrega em 2 dias',
  futura: 'A entregar',
}

/** Pagamento ainda não feito com o prazo já vencido */
export function pagamentoAtrasado(e: Encomenda, hoje = hojeISO()): boolean {
  return !e.pago && !!e.prazoPagamento && e.prazoPagamento < hoje
}

/** Encomendas que pedem atenção (entrega em até 2 dias ou atrasada) */
export const precisaAtencao = (e: Encomenda) => ['atrasada', 'hoje', 'amanha', 'dois-dias'].includes(prazoEntrega(e))

/** (11) 98765-4321 / (11) 3456-7890 */
export function mascaraTelefone(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

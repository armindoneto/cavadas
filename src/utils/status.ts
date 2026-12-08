import type { Conta } from '../types'
import { hojeISO, parseData } from './format'

export const DIAS_ALERTA = 7

export type StatusConta = 'paga' | 'atrasada' | 'proxima' | 'aberta'

export function diasAteVencimento(vencimento: string, hoje = hojeISO()): number {
  const ms = parseData(vencimento).getTime() - parseData(hoje).getTime()
  return Math.round(ms / 86_400_000)
}

export function statusDaConta(conta: Conta, hoje = hojeISO()): StatusConta {
  if (conta.pago) return 'paga'
  const dias = diasAteVencimento(conta.vencimento, hoje)
  if (dias < 0) return 'atrasada'
  if (dias <= DIAS_ALERTA) return 'proxima'
  return 'aberta'
}

export function rotuloStatus(conta: Conta, hoje = hojeISO()): string {
  const status = statusDaConta(conta, hoje)
  const dias = diasAteVencimento(conta.vencimento, hoje)
  switch (status) {
    case 'paga':
      return 'Paga'
    case 'atrasada':
      return dias === -1 ? 'Atrasada há 1 dia' : `Atrasada há ${-dias} dias`
    case 'proxima':
      if (dias === 0) return 'Vence hoje'
      if (dias === 1) return 'Vence amanhã'
      return `Vence em ${dias} dias`
    default:
      return 'Em aberto'
  }
}

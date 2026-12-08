const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const formatarMoeda = (valor: number) => moeda.format(valor)

/** Converte "YYYY-MM-DD" em Date no fuso local (sem deslocamento de UTC). */
export function parseData(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d)
}

export function formatarData(iso: string): string {
  return parseData(iso).toLocaleDateString('pt-BR')
}

export function hojeISO(): string {
  const d = new Date()
  return paraISO(d)
}

export function paraISO(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${dia}`
}

/** "YYYY-MM" do mês atual */
export function mesAtual(): string {
  return hojeISO().slice(0, 7)
}

export function deslocarMes(mes: string, delta: number): string {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + delta, 1)
  return paraISO(d).slice(0, 7)
}

export function nomeDoMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number)
  const txt = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return txt.charAt(0).toUpperCase() + txt.slice(1)
}

/** Aceita "1.234,56", "1234,56" ou "1234.56". Retorna NaN se inválido. */
export function parseValor(texto: string): number {
  let t = texto.trim().replace(/[R$\s]/g, '')
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN
  return Math.round(Number(t) * 100) / 100
}

/**
 * Máscara de valor monetário que preenche os centavos automaticamente:
 * "10" → "0,10", "100" → "1,00", "123456" → "1.234,56".
 */
export function mascaraValor(texto: string): string {
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13)
  if (!digitos) return ''
  const centavos = Number(digitos)
  return (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

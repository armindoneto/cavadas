// Estado da sincronização com o Supabase, alimentado por todas as chamadas à API
// (o cliente do Supabase usa fetchMonitorado). Usado pelo indicador do menu.

export type StatusSync = 'sincronizado' | 'salvando' | 'carregando' | 'erro' | 'offline'

export interface EstadoSync {
  status: StatusSync
  ultimaSync: Date | null
  erro: string | null
}

let leituras = 0
let gravacoes = 0
let ultimaSync: Date | null = null
let erro: string | null = null
const ouvintes = new Set<() => void>()
let estado: EstadoSync = calcular()

function calcular(): EstadoSync {
  const status: StatusSync = !navigator.onLine
    ? 'offline'
    : gravacoes > 0
      ? 'salvando'
      : leituras > 0
        ? 'carregando'
        : erro
          ? 'erro'
          : 'sincronizado'
  return { status, ultimaSync, erro }
}

function avisar() {
  estado = calcular()
  ouvintes.forEach((f) => f())
}

export function ouvirSync(f: () => void) {
  ouvintes.add(f)
  return () => {
    ouvintes.delete(f)
  }
}

export const estadoSync = () => estado

window.addEventListener('online', avisar)
window.addEventListener('offline', avisar)

async function mensagemDeErro(resp: Response): Promise<string> {
  try {
    const corpo = await resp.clone().json()
    return corpo?.message || `Erro ${resp.status}`
  } catch {
    return `Erro ${resp.status}`
  }
}

/** fetch que registra início, fim e falhas de cada chamada ao banco. */
export const fetchMonitorado: typeof fetch = async (entrada, init) => {
  const metodo = (init?.method || (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase()
  const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
  // Chamadas de função (login, sair...) não contam como gravação de dados
  const grava = metodo !== 'GET' && metodo !== 'HEAD' && !url.includes('/rpc/')
  if (grava) gravacoes++
  else leituras++
  avisar()
  try {
    const resp = await fetch(entrada, init)
    if (resp.ok) {
      ultimaSync = new Date()
      erro = null
    } else if (resp.status >= 500 || resp.status === 404 || (grava && resp.status >= 400)) {
      erro = await mensagemDeErro(resp)
    }
    return resp
  } catch (e) {
    erro = navigator.onLine ? 'Sem conexão com o banco de dados' : 'Sem internet'
    throw e
  } finally {
    if (grava) gravacoes--
    else leituras--
    avisar()
  }
}

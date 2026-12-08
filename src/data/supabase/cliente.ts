import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { fetchMonitorado } from '../sincronizacao'

// Aceita a URL com ou sem "/rest/v1" no final (a biblioteca acrescenta sozinha)
const URL = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '')
// Chave pública (publishable ou anon). Nunca use aqui a chave secreta/service_role.
const CHAVE = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY

/** Schema do Postgres onde ficam as tabelas (veja supabase/migrations). */
export const SCHEMA = import.meta.env.VITE_SUPABASE_SCHEMA || 'cavadas'

/** Sem as variáveis do Supabase o sistema roda no modo local (dados no navegador). */
export const usandoSupabase = Boolean(URL && CHAVE)

const CHAVE_TOKEN = 'cavadas:token-admin'
let token: string | null = usandoSupabase ? localStorage.getItem(CHAVE_TOKEN) : null

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cliente: SupabaseClient<any, any, any> | null = null

/**
 * Cliente do Supabase. O código da sessão de Administração vai no cabeçalho
 * "x-cavadas-token"; as regras do banco (RLS) liberam os dados conforme ele.
 */
export function db() {
  if (!cliente) {
    cliente = createClient(URL!, CHAVE!, {
      db: { schema: SCHEMA },
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: token ? { 'x-cavadas-token': token } : {}, fetch: fetchMonitorado },
    })
  }
  return cliente
}

export function tokenAdmin() {
  return token
}

export function definirTokenAdmin(novo: string | null) {
  token = novo
  if (novo) localStorage.setItem(CHAVE_TOKEN, novo)
  else localStorage.removeItem(CHAVE_TOKEN)
  cliente = null // recria o cliente com o novo cabeçalho
}

/** Lança o erro do Supabase (se houver) e devolve os dados. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function ok<T = any>(resultado: { data: unknown; error: { message: string } | null }): T {
  if (resultado.error) throw new Error(traduzirErro(resultado.error.message))
  return resultado.data as T
}

function traduzirErro(msg: string): string {
  if (/row-level security|permission denied/i.test(msg)) return 'Acesso negado. Entre na Administração para fazer esta alteração.'
  if (/Invalid schema|schema must be one of/i.test(msg))
    return `O schema "${SCHEMA}" não está exposto na API do Supabase (Project Settings → Data API → Exposed schemas).`
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Não foi possível conectar ao banco de dados. Verifique a internet.'
  return msg
}

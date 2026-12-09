import { db, definirTokenAdmin, ok, tokenAdmin, usandoSupabase } from './supabase/cliente'

/**
 * Acesso à Administração.
 * - Supabase: senha única guardada (com hash) no banco; ao entrar, o banco devolve
 *   um código de sessão que acompanha cada pedido.
 * - Modo local: sem senha (apenas para testes).
 */
/** Com qual senha se entrou: Administração ou desenvolvedor */
export type Perfil = 'admin' | 'dev'

export interface Acesso {
  exigeSenha: boolean
  /** Perfil da sessão salva, se ainda for válida */
  verificar(): Promise<Perfil | null>
  /** Devolve o perfil, ou null se a senha estiver errada */
  entrar(senha: string): Promise<Perfil | null>
  sair(): Promise<void>
  alterarSenha(atual: string, nova: string): Promise<void>
}

const CHAVE_PERFIL = 'cavadas:perfil'

const acessoLocal: Acesso = {
  exigeSenha: false,
  // Modo local (testes): entra com acesso completo, como desenvolvedor
  async verificar() {
    return localStorage.getItem(CHAVE_PERFIL) === 'admin' ? 'dev' : null
  },
  async entrar() {
    localStorage.setItem(CHAVE_PERFIL, 'admin')
    return 'dev'
  },
  async sair() {
    localStorage.setItem(CHAVE_PERFIL, 'usuario')
  },
  async alterarSenha() {
    throw new Error('No modo local não há senha. Ela passa a existir quando o sistema está ligado ao Supabase.')
  },
}

const acessoSupabase: Acesso = {
  exigeSenha: true,
  async verificar() {
    if (!tokenAdmin()) return null
    const perfil = ok<Perfil | null>(await db().rpc('perfil_atual'))
    if (!perfil) definirTokenAdmin(null)
    return perfil
  },
  async entrar(senha) {
    const token = ok<string | null>(await db().rpc('entrar', { senha }))
    if (!token) return null
    definirTokenAdmin(token)
    return ok<Perfil | null>(await db().rpc('perfil_atual'))
  },
  async sair() {
    try {
      await db().rpc('sair')
    } finally {
      definirTokenAdmin(null)
    }
  },
  async alterarSenha(atual, nova) {
    const certo = ok<boolean>(await db().rpc('alterar_senha', { senha_atual: atual, nova_senha: nova }))
    if (!certo) throw new Error('A senha atual está incorreta.')
  },
}

export const acesso: Acesso = usandoSupabase ? acessoSupabase : acessoLocal

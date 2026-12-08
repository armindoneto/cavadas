import { db, definirTokenAdmin, ok, tokenAdmin, usandoSupabase } from './supabase/cliente'

/**
 * Acesso à Administração.
 * - Supabase: senha única guardada (com hash) no banco; ao entrar, o banco devolve
 *   um código de sessão que acompanha cada pedido.
 * - Modo local: sem senha (apenas para testes).
 */
export interface Acesso {
  exigeSenha: boolean
  /** A sessão salva ainda é válida? */
  verificar(): Promise<boolean>
  /** Devolve false se a senha estiver errada */
  entrar(senha: string): Promise<boolean>
  sair(): Promise<void>
  alterarSenha(atual: string, nova: string): Promise<void>
}

const CHAVE_PERFIL = 'cavadas:perfil'

const acessoLocal: Acesso = {
  exigeSenha: false,
  async verificar() {
    return localStorage.getItem(CHAVE_PERFIL) === 'admin'
  },
  async entrar() {
    localStorage.setItem(CHAVE_PERFIL, 'admin')
    return true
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
    if (!tokenAdmin()) return false
    const valido = ok<boolean>(await db().rpc('e_admin'))
    if (!valido) definirTokenAdmin(null)
    return valido
  },
  async entrar(senha) {
    const token = ok<string | null>(await db().rpc('entrar', { senha }))
    if (!token) return false
    definirTokenAdmin(token)
    return true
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

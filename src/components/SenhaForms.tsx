import { useState, type FormEvent } from 'react'
import { acesso, type Perfil } from '../data/acesso'

export function EntrarForm({ onEntrou }: { onEntrou: (perfil: Perfil) => void }) {
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!senha) return setErro('Digite a senha.')
    setEnviando(true)
    setErro('')
    try {
      const perfil = await acesso.entrar(senha)
      if (perfil) onEntrou(perfil)
      else {
        setErro('Senha incorreta.')
        setSenha('')
      }
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="form" onSubmit={enviar}>
      <label>
        Senha da Administração
        <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoFocus autoComplete="current-password" />
      </label>
      {erro && <p className="erro">{erro}</p>}
      <footer className="form-rodape">
        <button type="submit" className="btn primario" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </footer>
    </form>
  )
}

export function AlterarSenhaForm({ onAlterada }: { onAlterada: () => void }) {
  const [atual, setAtual] = useState('')
  const [nova, setNova] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!atual || !nova) return setErro('Preencha a senha atual e a nova senha.')
    if (nova.length < 4) return setErro('A nova senha deve ter pelo menos 4 caracteres.')
    if (nova !== confirmacao) return setErro('A confirmação não confere com a nova senha.')
    setEnviando(true)
    try {
      await acesso.alterarSenha(atual, nova)
      alert('Senha alterada. Outros aparelhos que estavam na Administração precisarão entrar de novo.')
      onAlterada()
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="form" onSubmit={enviar}>
      <label>
        Senha atual
        <input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} autoFocus autoComplete="current-password" />
      </label>
      <label>
        Nova senha
        <input type="password" value={nova} onChange={(e) => setNova(e.target.value)} autoComplete="new-password" />
      </label>
      <label>
        Confirme a nova senha
        <input type="password" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} autoComplete="new-password" />
      </label>
      {erro && <p className="erro">{erro}</p>}
      <footer className="form-rodape">
        <button type="submit" className="btn primario" disabled={enviando}>
          {enviando ? 'Salvando…' : 'Alterar senha'}
        </button>
      </footer>
    </form>
  )
}

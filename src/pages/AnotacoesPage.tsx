import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { Nota, NotaMensagem } from '../types'
import { repo } from '../data'
import { useAoVoltar } from '../data/useAoVoltar'

const fmtDataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const fmtHora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const fmtDia = (iso: string) => {
  const d = new Date(iso)
  const hoje = new Date()
  const ontem = new Date()
  ontem.setDate(hoje.getDate() - 1)
  if (d.toDateString() === hoje.toDateString()) return 'Hoje'
  if (d.toDateString() === ontem.toDateString()) return 'Ontem'
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
}

/** Help Desk: chamados, cada um com uma conversa. */
export function AnotacoesPage() {
  const [notas, setNotas] = useState<Nota[]>([])
  const [mensagens, setMensagens] = useState<NotaMensagem[]>([])
  const [selecionada, setSelecionada] = useState<string | 'novo' | null>(null)
  const [busca, setBusca] = useState('')
  // Rascunho da mensagem de cada chamado (não se perde ao trocar de chamado)
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({})

  const carregar = useCallback(async () => {
    const [n, m] = await Promise.all([repo.listarNotas(), repo.listarMensagens()])
    setNotas(n)
    setMensagens(m)
  }, [])
  useEffect(() => {
    carregar()
  }, [carregar])
  useAoVoltar(carregar)

  const porChamado = useMemo(() => {
    const m = new Map<string, NotaMensagem[]>()
    mensagens.forEach((x) => m.set(x.notaId, [...(m.get(x.notaId) ?? []), x]))
    return m
  }, [mensagens])

  const filtradas = useMemo(() => {
    const b = busca.trim().toLowerCase()
    if (!b) return notas
    return notas.filter(
      (n) => n.titulo.toLowerCase().includes(b) || (porChamado.get(n.id) ?? []).some((m) => m.texto.toLowerCase().includes(b)),
    )
  }, [notas, busca, porChamado])

  const atual = notas.find((n) => n.id === selecionada)
  const temRascunho = Object.values(rascunhos).some((r) => r.trim())

  // Avisa ao fechar a página com mensagem digitada e não enviada
  useEffect(() => {
    if (!temRascunho) return
    const antes = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', antes)
    return () => window.removeEventListener('beforeunload', antes)
  }, [temRascunho])

  const abertos = notas.filter((n) => !n.resolvida).length

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Help Desk</h1>
          <p className="sub">
            {abertos} chamado(s) aberto(s) · {notas.length - abertos} resolvido(s)
          </p>
        </div>
        <button className="btn primario" onClick={() => setSelecionada('novo')}>
          + Novo chamado
        </button>
      </header>

      <div className="notas">
        <aside className="notas-lista">
          <input placeholder="Buscar nos chamados…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {filtradas.length === 0 ? (
            <p className="sub notas-vazio">{notas.length ? 'Nenhum chamado encontrado.' : 'Nenhum chamado ainda.'}</p>
          ) : (
            filtradas.map((n) => {
              const msgs = porChamado.get(n.id) ?? []
              const ultima = msgs[msgs.length - 1]
              return (
                <button
                  key={n.id}
                  className={`nota-item ${n.id === selecionada ? 'ativa' : ''} ${n.resolvida ? 'resolvida' : ''} ${n.fixada ? 'fixada' : ''}`}
                  onClick={() => setSelecionada(n.id)}
                >
                  <strong>
                    {n.fixada && <span className="nota-pino">📌 </span>}
                    {n.resolvida && <span className="nota-check">✓ </span>}
                    {n.titulo || 'Chamado sem título'}
                  </strong>
                  <span className="nota-previa">{ultima ? ultima.texto.replace(/\s+/g, ' ') : 'Sem mensagens'}</span>
                  <small>
                    {msgs.length} mensage{msgs.length === 1 ? 'm' : 'ns'} · {fmtDataHora(n.atualizadoEm)}
                    {rascunhos[n.id]?.trim() ? ' · ✎ rascunho' : ''}
                  </small>
                </button>
              )
            })
          )}
        </aside>

        {selecionada === 'novo' ? (
          <NovoChamado
            onCriado={async (id) => {
              await carregar()
              setSelecionada(id)
            }}
          />
        ) : atual ? (
          <Conversa
            key={atual.id}
            nota={atual}
            mensagens={porChamado.get(atual.id) ?? []}
            rascunho={rascunhos[atual.id] ?? ''}
            setRascunho={(t) => setRascunhos((r) => ({ ...r, [atual.id]: t }))}
            recarregar={carregar}
            onExcluido={() => setSelecionada(null)}
          />
        ) : (
          <div className="nota-editor nota-placeholder">
            <p>Selecione um chamado ao lado ou abra um novo.</p>
            <button className="btn primario" onClick={() => setSelecionada('novo')}>
              + Novo chamado
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

/* ---------- Novo chamado ---------- */

function NovoChamado({ onCriado }: { onCriado: (id: string) => void }) {
  const [titulo, setTitulo] = useState('')
  const [mensagem, setMensagem] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function criar(e: FormEvent) {
    e.preventDefault()
    if (!titulo.trim()) return setErro('Dê um título ao chamado.')
    if (!mensagem.trim()) return setErro('Escreva a primeira mensagem.')
    setEnviando(true)
    try {
      const nota = await repo.criarChamado(titulo, mensagem)
      onCriado(nota.id)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="nota-editor chat novo-chamado" onSubmit={criar}>
      <div className="chat-topo">
        <input className="nota-titulo" placeholder="Título do chamado" value={titulo} onChange={(e) => setTitulo(e.target.value)} autoFocus />
      </div>
      <textarea
        className="novo-chamado-texto"
        placeholder="Descreva o chamado (primeira mensagem)…"
        value={mensagem}
        onChange={(e) => setMensagem(e.target.value)}
      />
      <footer>
        <span>{erro && <span className="erro">{erro}</span>}</span>
        <button type="submit" className="btn primario" disabled={enviando}>
          Abrir chamado
        </button>
      </footer>
    </form>
  )
}

/* ---------- Conversa de um chamado ---------- */

interface ConversaProps {
  nota: Nota
  mensagens: NotaMensagem[]
  rascunho: string
  setRascunho: (t: string) => void
  recarregar: () => Promise<void>
  onExcluido: () => void
}

function Conversa({ nota, mensagens, rascunho, setRascunho, recarregar, onExcluido }: ConversaProps) {
  const [editandoTitulo, setEditandoTitulo] = useState(false)
  const [titulo, setTitulo] = useState(nota.titulo)
  const [enviando, setEnviando] = useState(false)
  const fim = useRef<HTMLDivElement>(null)

  // Mostra sempre a mensagem mais recente
  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'end' })
  }, [mensagens.length])

  const acao = async (f: () => Promise<unknown>) => {
    try {
      await f()
    } finally {
      await recarregar()
    }
  }

  async function enviar() {
    if (!rascunho.trim() || enviando) return
    setEnviando(true)
    try {
      await repo.enviarMensagem(nota.id, rascunho)
      setRascunho('')
      await recarregar()
    } finally {
      setEnviando(false)
    }
  }

  function aoDigitar(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter envia; Shift+Enter quebra a linha
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      enviar()
    }
  }

  async function salvarTitulo() {
    setEditandoTitulo(false)
    if (titulo.trim() && titulo.trim() !== nota.titulo) await acao(() => repo.renomearNota(nota.id, titulo))
    else setTitulo(nota.titulo)
  }

  async function excluirChamado() {
    if (!confirm(`Excluir o chamado "${nota.titulo || 'sem título'}" e todas as mensagens?`)) return
    await acao(() => repo.removerNota(nota.id))
    onExcluido()
  }

  async function excluirMensagem(m: NotaMensagem) {
    if (!confirm('Excluir esta mensagem?')) return
    await acao(() => repo.removerMensagem(m.id))
  }

  return (
    <div className={`nota-editor chat ${nota.resolvida ? 'resolvida' : ''} ${nota.fixada ? 'fixada' : ''}`}>
      {nota.fixada && <div className="nota-faixa-fixada">📌 Fixado no topo</div>}
      {nota.resolvida && (
        <div className="nota-faixa-resolvida">✓ Resolvido{nota.resolvidaEm ? ` em ${fmtDataHora(nota.resolvidaEm)}` : ''}</div>
      )}

      <div className="chat-topo">
        {editandoTitulo ? (
          <input
            className="nota-titulo"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            onBlur={salvarTitulo}
            onKeyDown={(e) => {
              if (e.key === 'Enter') salvarTitulo()
              if (e.key === 'Escape') {
                e.preventDefault()
                setTitulo(nota.titulo)
                setEditandoTitulo(false)
              }
            }}
            autoFocus
          />
        ) : (
          <h2 className="chat-titulo" onClick={() => setEditandoTitulo(true)} title="Clique para renomear">
            {nota.titulo || 'Chamado sem título'} <span className="chat-lapis">✎</span>
          </h2>
        )}
        <div className="botoes">
          <button className={`btn pequeno ${nota.fixada ? '' : 'btn-fixar'}`} onClick={() => acao(() => repo.marcarNotaFixada(nota.id, !nota.fixada))}>
            {nota.fixada ? 'Desafixar' : '📌 Fixar'}
          </button>
          <button
            className={`btn pequeno ${nota.resolvida ? '' : 'btn-resolver'}`}
            onClick={() => acao(() => repo.marcarNotaResolvida(nota.id, !nota.resolvida))}
          >
            {nota.resolvida ? '↺ Reabrir' : '✓ Resolvido'}
          </button>
          <button className="btn pequeno perigo" onClick={excluirChamado}>
            Excluir
          </button>
        </div>
      </div>

      <div className="chat-mensagens">
        <p className="chat-aberto">Chamado aberto em {fmtDataHora(nota.criadoEm)}</p>
        {mensagens.map((m, i) => {
          const novoDia = i === 0 || new Date(mensagens[i - 1].criadoEm).toDateString() !== new Date(m.criadoEm).toDateString()
          return (
            <Fragment key={m.id}>
              {novoDia && <div className="chat-dia">{fmtDia(m.criadoEm)}</div>}
              <div className="chat-msg">
                <div className="chat-balao">
                  <p>{m.texto}</p>
                  <span className="chat-hora">{fmtHora(m.criadoEm)}</span>
                </div>
                <button className="chat-excluir" onClick={() => excluirMensagem(m)} title="Excluir mensagem" aria-label="Excluir mensagem">
                  ×
                </button>
              </div>
            </Fragment>
          )
        })}
        <div ref={fim} />
      </div>

      <div className="chat-envio">
        <textarea
          placeholder={nota.resolvida ? 'Chamado resolvido. Escreva para adicionar uma mensagem…' : 'Escreva uma mensagem…'}
          value={rascunho}
          onChange={(e) => setRascunho(e.target.value)}
          onKeyDown={aoDigitar}
          rows={2}
          autoFocus
        />
        <button className="btn primario" onClick={enviar} disabled={!rascunho.trim() || enviando}>
          Enviar
        </button>
      </div>
      <p className="chat-dica">Enter envia · Shift+Enter quebra a linha</p>
    </div>
  )
}

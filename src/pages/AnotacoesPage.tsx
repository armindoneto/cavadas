import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactElement } from 'react'
import type { Nota, NotaMensagem, NotasAtualizacao } from '../types'
import type { Perfil } from '../data/acesso'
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
  const t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

const NOME_AUTOR = { admin: 'Administração', dev: 'Desenvolvedor' }

/** Help Desk: notas de atualização (topo) e chamados, cada um com uma conversa. */
export function AnotacoesPage({ perfil }: { perfil: Perfil }) {
  const [notas, setNotas] = useState<Nota[]>([])
  const [mensagens, setMensagens] = useState<NotaMensagem[]>([])
  const [atualizacoes, setAtualizacoes] = useState<NotasAtualizacao>({ texto: '', atualizadoEm: null })
  const [selecionada, setSelecionada] = useState<string | 'novo' | 'atualizacoes' | null>(null)
  const [busca, setBusca] = useState('')
  // Rascunho da mensagem de cada chamado (não se perde ao trocar de chamado)
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({})

  const carregar = useCallback(async () => {
    const [n, m, a] = await Promise.all([repo.listarNotas(), repo.listarMensagens(), repo.obterNotasAtualizacao()])
    setNotas(n)
    setMensagens(m)
    setAtualizacoes(a)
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

  // Arquivo: só o desenvolvedor vê (o banco nem envia os arquivados para a Administração)
  const [verArquivo, setVerArquivo] = useState(false)
  const ativas = useMemo(() => notas.filter((n) => !n.arquivada), [notas])
  const arquivadas = useMemo(
    () => notas.filter((n) => n.arquivada).sort((a, b) => (b.arquivadaEm ?? '').localeCompare(a.arquivadaEm ?? '')),
    [notas],
  )
  const listaAtual = verArquivo ? arquivadas : ativas

  const filtradas = useMemo(() => {
    const b = busca.trim().toLowerCase()
    if (!b) return listaAtual
    return listaAtual.filter(
      (n) => n.titulo.toLowerCase().includes(b) || (porChamado.get(n.id) ?? []).some((m) => m.texto.toLowerCase().includes(b)),
    )
  }, [listaAtual, busca, porChamado])

  const atual = notas.find((n) => n.id === selecionada)
  const temRascunho = Object.values(rascunhos).some((r) => r.trim())

  // Avisa ao fechar a página com mensagem digitada e não enviada
  useEffect(() => {
    if (!temRascunho) return
    const antes = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', antes)
    return () => window.removeEventListener('beforeunload', antes)
  }, [temRascunho])

  const abertos = ativas.filter((n) => !n.resolvida).length

  return (
    <section className={`helpdesk ${selecionada ? 'com-selecao' : ''}`}>
      <header className="pagina-topo">
        <div>
          <h1>Help Desk</h1>
          <p className="sub">
            {abertos} chamado(s) aberto(s) · {ativas.length - abertos} resolvido(s)
            {perfil === 'dev' && arquivadas.length > 0 && ` · ${arquivadas.length} arquivado(s)`}
          </p>
        </div>
        <button className="btn primario" onClick={() => setSelecionada('novo')}>
          + Novo chamado
        </button>
      </header>

      <div className={`notas ${selecionada ? 'com-selecao' : ''}`}>
        <aside className="notas-lista">
          <input
            placeholder={verArquivo ? 'Buscar no arquivo…' : 'Buscar nos chamados…'}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          {perfil === 'dev' && (
            <button
              className={`btn-arquivo ${verArquivo ? 'ativo' : ''}`}
              onClick={() => {
                setVerArquivo((v) => !v)
                setSelecionada(null)
              }}
            >
              {verArquivo ? '‹ Voltar aos chamados' : `📦 Arquivo (${arquivadas.length})`}
            </button>
          )}
          {!verArquivo && (
          <button
            className={`nota-item atualizacoes ${selecionada === 'atualizacoes' ? 'ativa' : ''}`}
            onClick={() => setSelecionada('atualizacoes')}
          >
            <strong>📋 Notas de Atualização</strong>
            <span className="nota-previa">{atualizacoes.texto.split('\n').find((l) => l.trim()) ?? 'Nenhuma nota ainda'}</span>
            {atualizacoes.atualizadoEm && <small>Atualizado em {fmtDataHora(atualizacoes.atualizadoEm)}</small>}
          </button>
          )}
          {filtradas.length === 0 ? (
            <p className="sub notas-vazio">
              {verArquivo
                ? arquivadas.length
                  ? 'Nenhum chamado arquivado encontrado.'
                  : 'Nenhum chamado arquivado.'
                : ativas.length
                  ? 'Nenhum chamado encontrado.'
                  : 'Nenhum chamado ainda.'}
            </p>
          ) : (
            filtradas.map((n) => {
              const msgs = porChamado.get(n.id) ?? []
              const ultima = msgs[msgs.length - 1]
              return (
                <button
                  key={n.id}
                  className={`nota-item ${n.id === selecionada ? 'ativa' : ''} ${n.arquivada ? 'arquivada' : `${n.resolvida ? 'resolvida' : ''} ${n.fixada ? 'fixada' : ''}`}`}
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

        <div className="notas-painel">
          <button className="voltar-celular" onClick={() => setSelecionada(null)}>
            ‹ Chamados
          </button>
        {selecionada === 'atualizacoes' ? (
          <PainelAtualizacoes
            atualizacoes={atualizacoes}
            podeEditar={perfil === 'dev'}
            recarregar={carregar}
          />
        ) : selecionada === 'novo' ? (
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
            perfil={perfil}
            mensagens={porChamado.get(atual.id) ?? []}
            rascunho={rascunhos[atual.id] ?? ''}
            setRascunho={(t) => setRascunhos((r) => ({ ...r, [atual.id]: t }))}
            recarregar={carregar}
            onExcluido={() => setSelecionada(null)}
            onArquivado={() => setSelecionada(null)}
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
  perfil: Perfil
  mensagens: NotaMensagem[]
  rascunho: string
  setRascunho: (t: string) => void
  recarregar: () => Promise<void>
  onExcluido: () => void
  onArquivado: () => void
}

function Conversa({ nota, perfil, mensagens, rascunho, setRascunho, recarregar, onExcluido, onArquivado }: ConversaProps) {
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
      await repo.enviarMensagem(nota.id, rascunho, perfil)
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

  async function alternarArquivo() {
    if (!nota.arquivada && !confirm(`Arquivar o chamado "${nota.titulo || 'sem título'}"? Ele sai da lista e fica no Arquivo.`)) return
    await acao(() => repo.marcarNotaArquivada(nota.id, !nota.arquivada))
    onArquivado()
  }

  async function excluirMensagem(m: NotaMensagem) {
    if (!confirm('Excluir esta mensagem?')) return
    await acao(() => repo.removerMensagem(m.id))
  }

  return (
    <div className={`nota-editor chat ${nota.arquivada ? 'arquivada' : `${nota.resolvida ? 'resolvida' : ''} ${nota.fixada ? 'fixada' : ''}`}`}>
      {nota.arquivada && (
        <div className="nota-faixa-arquivada">📦 Arquivado{nota.arquivadaEm ? ` em ${fmtDataHora(nota.arquivadaEm)}` : ''}</div>
      )}
      {!nota.arquivada && nota.fixada && <div className="nota-faixa-fixada">📌 Fixado no topo</div>}
      {!nota.arquivada && nota.resolvida && (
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
          {perfil === 'dev' && (
            <button className="btn pequeno" onClick={alternarArquivo} title={nota.arquivada ? 'Voltar o chamado para a lista' : 'Mover para o Arquivo'}>
              {nota.arquivada ? '📤 Desarquivar' : '📦 Arquivar'}
            </button>
          )}
          {!nota.arquivada && (
          <>
          <button className={`btn pequeno ${nota.fixada ? '' : 'btn-fixar'}`} onClick={() => acao(() => repo.marcarNotaFixada(nota.id, !nota.fixada))}>
            {nota.fixada ? 'Desafixar' : '📌 Fixar'}
          </button>
          <button
            className={`btn pequeno ${nota.resolvida ? '' : 'btn-resolver'}`}
            onClick={() => acao(() => repo.marcarNotaResolvida(nota.id, !nota.resolvida))}
          >
            {nota.resolvida ? '↺ Reabrir' : '✓ Resolvido'}
          </button>
          </>
          )}
          <button className="btn pequeno perigo" onClick={excluirChamado}>
            Excluir
          </button>
        </div>
      </div>

      <div className="chat-mensagens">
        <p className="chat-aberto">Chamado aberto em {fmtDataHora(nota.criadoEm)}</p>
        {mensagens.map((m, i) => {
          const anterior = mensagens[i - 1]
          const novoDia = !anterior || new Date(anterior.criadoEm).toDateString() !== new Date(m.criadoEm).toDateString()
          const minha = m.autor === perfil
          // Cada um exclui as próprias mensagens; o desenvolvedor pode excluir qualquer uma
          const podeExcluir = minha || perfil === 'dev'
          return (
            <Fragment key={m.id}>
              {novoDia && <div className="chat-dia">{fmtDia(m.criadoEm)}</div>}
              {(novoDia || anterior.autor !== m.autor) && (
                <div className={`chat-autor ${minha ? 'minha' : 'outra'} ${m.autor}`}>{NOME_AUTOR[m.autor]}</div>
              )}
              <div className={`chat-msg ${minha ? 'minha' : 'outra'} ${m.autor}`}>
                <div className="chat-balao">
                  <p>{m.texto}</p>
                  <span className="chat-hora">{fmtHora(m.criadoEm)}</span>
                </div>
                {podeExcluir && (
                  <button className="chat-excluir" onClick={() => excluirMensagem(m)} title="Excluir mensagem" aria-label="Excluir mensagem">
                    ×
                  </button>
                )}
              </div>
            </Fragment>
          )
        })}
        <div ref={fim} />
      </div>

      {nota.arquivada ? (
        <p className="chat-arquivado">Chamado arquivado. Desarquive para enviar mensagens.</p>
      ) : (
      <>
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
      </>
      )}
    </div>
  )
}

/* ---------- Notas de atualização ---------- */

/** Mostra o texto com formatação simples: linhas "v1.2.3" viram títulos e linhas com "-" viram itens. */
function TextoAtualizacoes({ texto }: { texto: string }) {
  const blocos: ReactElement[] = []
  let itens: string[] = []
  const fecharLista = () => {
    if (itens.length) blocos.push(<ul key={`l${blocos.length}`}>{itens.map((t, i) => <li key={i}>{t}</li>)}</ul>)
    itens = []
  }
  texto.split('\n').forEach((linha, i) => {
    const t = linha.trim()
    if (/^[-•*]\s+/.test(t)) return itens.push(t.replace(/^[-•*]\s+/, ''))
    fecharLista()
    if (!t) return
    if (/^v?\d+(\.\d+)+/i.test(t)) blocos.push(<h3 key={i}>{t}</h3>)
    else blocos.push(<p key={i}>{t}</p>)
  })
  fecharLista()
  return <div className="atualizacoes-texto">{blocos}</div>
}

function PainelAtualizacoes({
  atualizacoes,
  podeEditar,
  recarregar,
}: {
  atualizacoes: NotasAtualizacao
  podeEditar: boolean
  recarregar: () => Promise<void>
}) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(atualizacoes.texto)
  const [salvando, setSalvando] = useState(false)

  async function salvar() {
    setSalvando(true)
    try {
      await repo.salvarNotasAtualizacao(texto)
      setEditando(false)
    } finally {
      setSalvando(false)
      await recarregar()
    }
  }

  return (
    <div className="nota-editor chat painel-atualizacoes">
      <div className="chat-topo">
        <h2 className="chat-titulo">📋 Notas de Atualização</h2>
        {podeEditar && !editando && (
          <button
            className="btn pequeno"
            onClick={() => {
              setTexto(atualizacoes.texto)
              setEditando(true)
            }}
          >
            ✎ Editar
          </button>
        )}
      </div>
      {editando ? (
        <>
          <textarea className="novo-chamado-texto" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
          <footer>
            <span className="sub">Linhas como "v0.3.5" viram títulos; linhas começando com "-" viram itens.</span>
            <div className="botoes">
              <button className="btn" onClick={() => setEditando(false)}>
                Cancelar
              </button>
              <button className="btn primario" onClick={salvar} disabled={salvando}>
                Salvar
              </button>
            </div>
          </footer>
        </>
      ) : (
        <div className="chat-mensagens atualizacoes-corpo">
          {atualizacoes.texto.trim() ? (
            <TextoAtualizacoes texto={atualizacoes.texto} />
          ) : (
            <p className="sub">Nenhuma nota de atualização ainda.</p>
          )}
          {atualizacoes.atualizadoEm && <p className="chat-aberto">Atualizado em {fmtDataHora(atualizacoes.atualizadoEm)}</p>}
        </div>
      )}
    </div>
  )
}

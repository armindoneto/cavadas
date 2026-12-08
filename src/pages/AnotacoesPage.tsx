import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Nota } from '../types'
import { repo } from '../data'
import { useAoVoltar } from '../data/useAoVoltar'

const fmtData = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

const tituloExibido = (n: Pick<Nota, 'titulo' | 'texto'>) =>
  n.titulo || n.texto.trim().split('\n')[0].slice(0, 60) || 'Nota sem título'

export function AnotacoesPage() {
  const [notas, setNotas] = useState<Nota[]>([])
  const [selecionada, setSelecionada] = useState<string | null>(null) // id, 'nova' ou null
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [busca, setBusca] = useState('')
  const [aviso, setAviso] = useState('')

  const carregar = useCallback(async () => setNotas(await repo.listarNotas()), [])
  useEffect(() => {
    carregar()
  }, [carregar])
  useAoVoltar(carregar)

  const atual = notas.find((n) => n.id === selecionada)
  const alterada = selecionada === 'nova' ? !!(titulo.trim() || texto.trim()) : !!atual && (atual.titulo !== titulo.trim() || atual.texto !== texto)

  const filtradas = useMemo(() => {
    const b = busca.toLowerCase()
    return notas.filter((n) => !b || n.titulo.toLowerCase().includes(b) || n.texto.toLowerCase().includes(b))
  }, [notas, busca])

  function podeSair() {
    return !alterada || confirm('Existem alterações não salvas nesta nota. Descartar?')
  }

  function abrir(n: Nota | 'nova') {
    if (!podeSair()) return
    setAviso('')
    if (n === 'nova') {
      setSelecionada('nova')
      setTitulo('')
      setTexto('')
    } else {
      setSelecionada(n.id)
      setTitulo(n.titulo)
      setTexto(n.texto)
    }
  }

  const salvar = useCallback(async () => {
    if (!selecionada) return
    if (!titulo.trim() && !texto.trim()) return setAviso('Escreva algo antes de salvar.')
    const nota = await repo.salvarNota({ id: selecionada === 'nova' ? undefined : selecionada, titulo, texto })
    await carregar()
    setSelecionada(nota.id)
    setTitulo(nota.titulo)
    setAviso('✓ Nota salva')
  }, [selecionada, titulo, texto, carregar])

  async function alternarResolvida() {
    if (!atual) return
    if (alterada) await salvar() // guarda o texto antes de mudar a situação
    await repo.marcarNotaResolvida(atual.id, !atual.resolvida)
    await carregar()
    setAviso(atual.resolvida ? 'Nota reaberta' : '✓ Marcada como resolvida')
  }

  async function alternarFixada() {
    if (!atual) return
    if (alterada) await salvar()
    await repo.marcarNotaFixada(atual.id, !atual.fixada)
    await carregar()
    setAviso(atual.fixada ? 'Nota desafixada' : '📌 Nota fixada no topo')
  }

  async function excluir() {
    if (!atual || !confirm(`Excluir a nota "${tituloExibido(atual)}"?`)) return
    await repo.removerNota(atual.id)
    await carregar()
    setSelecionada(null)
  }

  // Ctrl+S / Cmd+S salva a nota aberta
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        salvar()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [salvar])

  // Avisa ao fechar/recarregar a página com alterações não salvas
  useEffect(() => {
    if (!alterada) return
    const antes = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', antes)
    return () => window.removeEventListener('beforeunload', antes)
  }, [alterada])

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Help Desk</h1>
          <p className="sub">{notas.length} nota(s)</p>
        </div>
        <button className="btn primario" onClick={() => abrir('nova')}>
          + Nova nota
        </button>
      </header>

      <div className="notas">
        <aside className="notas-lista">
          <input placeholder="Buscar nas notas…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {filtradas.length === 0 ? (
            <p className="sub notas-vazio">{notas.length ? 'Nenhuma nota encontrada.' : 'Nenhuma nota ainda.'}</p>
          ) : (
            filtradas.map((n) => (
              <button
                key={n.id}
                className={`nota-item ${n.id === selecionada ? 'ativa' : ''} ${n.resolvida ? 'resolvida' : ''} ${n.fixada ? 'fixada' : ''}`}
                onClick={() => abrir(n)}
              >
                <strong>
                  {n.fixada && <span className="nota-pino">📌 </span>}
                  {n.resolvida && <span className="nota-check">✓ </span>}
                  {tituloExibido(n)}
                </strong>
                <span className="nota-previa">{n.titulo ? n.texto.slice(0, 90) : n.texto.split('\n').slice(1).join(' ').slice(0, 90)}</span>
                <small>{fmtData(n.atualizadoEm)}</small>
              </button>
            ))
          )}
        </aside>

        {selecionada ? (
          <div className={`nota-editor ${atual?.resolvida ? 'resolvida' : ''} ${atual?.fixada ? 'fixada' : ''}`}>
            {atual?.fixada && <div className="nota-faixa-fixada">📌 Fixada no topo</div>}
            {atual?.resolvida && (
              <div className="nota-faixa-resolvida">
                ✓ Resolvida{atual.resolvidaEm ? ` em ${fmtData(atual.resolvidaEm)}` : ''}
              </div>
            )}
            <input
              className="nota-titulo"
              placeholder="Título (opcional)"
              value={titulo}
              onChange={(e) => {
                setTitulo(e.target.value)
                setAviso('')
              }}
            />
            <textarea
              placeholder="Escreva sua anotação…"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value)
                setAviso('')
              }}
              autoFocus
            />
            <footer>
              <span className="sub">
                {aviso ? (
                  <span className={aviso.startsWith('✓') || aviso.startsWith('📌') ? 'ok-salvo' : aviso === 'Nota reaberta' || aviso === 'Nota desafixada' ? '' : 'erro'}>
                    {aviso}
                  </span>
                ) : alterada ? (
                  'Alterações não salvas · Ctrl+S para salvar'
                ) : atual ? (
                  `Atualizada em ${fmtData(atual.atualizadoEm)}`
                ) : (
                  ''
                )}
              </span>
              <div className="botoes">
                {atual && (
                  <button className="btn perigo" onClick={excluir}>
                    Excluir
                  </button>
                )}
                {atual && (
                  <button
                    className={`btn ${atual.fixada ? '' : 'btn-fixar'}`}
                    onClick={alternarFixada}
                    title={atual.fixada ? 'Tirar a nota do topo' : 'Manter a nota sempre no topo da lista'}
                  >
                    {atual.fixada ? 'Desafixar' : '📌 Fixar'}
                  </button>
                )}
                {atual && (
                  <button
                    className={`btn ${atual.resolvida ? '' : 'btn-resolver'}`}
                    onClick={alternarResolvida}
                    title={atual.resolvida ? 'Voltar a nota para em aberto' : 'Marcar como finalizada'}
                  >
                    {atual.resolvida ? '↺ Reabrir' : '✓ Resolvido'}
                  </button>
                )}
                <button className="btn primario" onClick={salvar} disabled={!alterada}>
                  Salvar
                </button>
              </div>
            </footer>
          </div>
        ) : (
          <div className="nota-editor nota-placeholder">
            <p>Selecione uma nota ao lado ou crie uma nova.</p>
            <button className="btn primario" onClick={() => abrir('nova')}>
              + Nova nota
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

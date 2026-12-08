import { useEffect, useMemo, useRef, useState } from 'react'
import { exportarDados, importarDados } from './data/backup'
import { useDados } from './data/useDados'
import { useEscala } from './data/useEscala'
import { ContasPage } from './pages/ContasPage'
import { FornecedoresPage } from './pages/FornecedoresPage'
import { EscalaDiaPage } from './pages/escala/EscalaDiaPage'
import { CoberturaSemanaPage } from './pages/escala/CoberturaSemanaPage'
import { FuncionariosPage } from './pages/escala/FuncionariosPage'
import { IndisponibilidadesPage } from './pages/escala/IndisponibilidadesPage'
import { EscalaMensalPage } from './pages/escala/EscalaMensalPage'
import { FuncionamentoPage } from './pages/escala/FuncionamentoPage'
import { AnotacoesPage } from './pages/AnotacoesPage'
import { statusDaConta } from './utils/status'
import { coberturaDoDia } from './utils/escala'
import { hojeISO } from './utils/format'

type Pagina =
  | 'contas'
  | 'fornecedores'
  | 'escala-dia'
  | 'escala-mensal'
  | 'escala-semana'
  | 'funcionarios'
  | 'indisponibilidades'
  | 'funcionamento'
  | 'anotacoes'

/** Páginas que o usuário comum (sem Administração) pode acessar */
const PAGINAS_COMUM: Pagina[] = ['escala-dia', 'escala-mensal']

interface ItemMenu {
  id: Pagina
  rotulo: string
  alerta?: number
}

interface GrupoMenu {
  id: string
  rotulo: string
  icone: string
  itens: ItemMenu[]
}

const CHAVE_PAGINA = 'cavadas:pagina'
const CHAVE_PERFIL = 'cavadas:perfil'

export function App() {
  const dados = useDados()
  const escala = useEscala()
  // Perfil temporário: sem login por enquanto, basta clicar em "Administração"
  const [admin, setAdmin] = useState(() => localStorage.getItem(CHAVE_PERFIL) === 'admin')
  const [paginaSalva, setPagina] = useState<Pagina>(() => (localStorage.getItem(CHAVE_PAGINA) as Pagina) || 'contas')
  const pagina: Pagina = admin || PAGINAS_COMUM.includes(paginaSalva) ? paginaSalva : 'escala-dia'
  const [dataEscala, setDataEscala] = useState(hojeISO())
  const inputBackup = useRef<HTMLInputElement>(null)

  async function aoImportar(arquivo: File | undefined) {
    if (inputBackup.current) inputBackup.current.value = ''
    if (!arquivo) return
    if (!confirm(`Importar "${arquivo.name}"?\n\nTodos os dados atuais deste navegador serão substituídos pelos do arquivo.`)) return
    try {
      await importarDados(arquivo)
      window.location.reload()
    } catch (e) {
      alert((e as Error).message)
    }
  }

  useEffect(() => localStorage.setItem(CHAVE_PAGINA, paginaSalva), [paginaSalva])
  useEffect(() => localStorage.setItem(CHAVE_PERFIL, admin ? 'admin' : 'usuario'), [admin])

  function alternarAdmin() {
    if (admin) {
      setAdmin(false)
      return
    }
    setAdmin(true)
    setAbertos((s) => new Set([...s, 'escala']))
  }

  const alertasContas = dados.contas.filter((c) => {
    const s = statusDaConta(c)
    return s === 'atrasada' || s === 'proxima'
  }).length

  const faltaHoje = useMemo(() => {
    if (!escala.funcionarios.some((f) => f.ativo)) return 0
    return coberturaDoDia(hojeISO(), escala.funcionarios, escala.turnos, escala.indisponibilidades, escala.config).filter(
      (c) => c.falta > 0,
    ).length
  }, [escala])

  const todosGrupos: GrupoMenu[] = [
    {
      id: 'financeiro',
      rotulo: 'Contas e Credores',
      icone: '💰',
      itens: [
        { id: 'contas', rotulo: 'Contas', alerta: alertasContas },
        { id: 'fornecedores', rotulo: 'Credores' },
      ],
    },
    {
      id: 'escala',
      rotulo: 'Escala',
      icone: '🗓',
      itens: [
        { id: 'escala-dia', rotulo: 'Escala do dia', alerta: faltaHoje },
        { id: 'escala-mensal', rotulo: 'Escala mensal' },
        { id: 'escala-semana', rotulo: 'Cobertura da semana' },
        { id: 'funcionarios', rotulo: 'Funcionários' },
        { id: 'indisponibilidades', rotulo: 'Indisponibilidades' },
        { id: 'funcionamento', rotulo: 'Funcionamento' },
      ],
    },
  ]

  const grupos: GrupoMenu[] = admin
    ? todosGrupos
    : [{ ...todosGrupos[1], itens: todosGrupos[1].itens.filter((i) => PAGINAS_COMUM.includes(i.id)) }]

  const grupoAtual = grupos.find((g) => g.itens.some((i) => i.id === pagina))?.id
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set(grupoAtual ? [grupoAtual, 'escala'] : ['escala']))
  const alternarGrupo = (id: string) =>
    setAbertos((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  function renderPagina() {
    if (dados.carregando || escala.carregando) return <p className="sub">Carregando…</p>
    switch (pagina) {
      case 'contas':
        return <ContasPage dados={dados} />
      case 'fornecedores':
        return <FornecedoresPage dados={dados} />
      case 'escala-dia':
        return (
          <EscalaDiaPage
            escala={escala}
            data={dataEscala}
            setData={setDataEscala}
            somenteLeitura={!admin}
            abrirFuncionamento={() => setPagina('funcionamento')}
          />
        )
      case 'escala-semana':
        return (
          <CoberturaSemanaPage
            escala={escala}
            data={dataEscala}
            setData={setDataEscala}
            abrirDia={(d) => {
              setDataEscala(d)
              setPagina('escala-dia')
            }}
          />
        )
      case 'escala-mensal':
        return (
          <EscalaMensalPage
            escala={escala}
            abrirDia={(d) => {
              setDataEscala(d)
              setPagina('escala-dia')
            }}
          />
        )
      case 'funcionarios':
        return <FuncionariosPage escala={escala} />
      case 'indisponibilidades':
        return <IndisponibilidadesPage escala={escala} />
      case 'funcionamento':
        return <FuncionamentoPage escala={escala} />
      case 'anotacoes':
        return <AnotacoesPage />
    }
  }

  return (
    <div className="app">
      <aside className="menu">
        <div className="marca">
          <img src="/logo-claro.png" alt="Cavadas Padaria" />
        </div>
        <nav>
          {grupos.map((g) => {
            const aberto = abertos.has(g.id)
            const alertaGrupo = g.itens.reduce((s, i) => s + (i.alerta ?? 0), 0)
            return (
              <div key={g.id} className={`grupo ${aberto ? 'aberto' : ''} ${grupoAtual === g.id ? 'atual' : ''}`}>
                <button className="grupo-titulo" onClick={() => alternarGrupo(g.id)} aria-expanded={aberto}>
                  <span>
                    <span className="grupo-icone">{g.icone}</span> {g.rotulo}
                  </span>
                  <span className="grupo-direita">
                    {!aberto && alertaGrupo > 0 && <span className="contador">{alertaGrupo}</span>}
                    <span className="seta">▾</span>
                  </span>
                </button>
                {aberto && (
                  <div className="grupo-itens">
                    {g.itens.map((i) => (
                      <button key={i.id} className={pagina === i.id ? 'ativo' : ''} onClick={() => setPagina(i.id)}>
                        {i.rotulo}
                        {!!i.alerta && <span className="contador">{i.alerta}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
        <div className="menu-rodape">
          {admin && <p>Dados salvos neste navegador</p>}
          {admin && (
          <div className="backup">
            <button onClick={exportarDados} title="Baixar um arquivo com todos os dados">
              ⬇ Exportar
            </button>
            <button onClick={() => inputBackup.current?.click()} title="Carregar dados de um arquivo exportado">
              ⬆ Importar
            </button>
            <input
              ref={inputBackup}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => aoImportar(e.target.files?.[0])}
            />
          </div>
          )}
          {admin && (
            <button className={`btn-notas ${pagina === 'anotacoes' ? 'ativo' : ''}`} onClick={() => setPagina('anotacoes')}>
              📝 Help Desk
            </button>
          )}
          <button className={`btn-admin ${admin ? 'ativo' : ''}`} onClick={alternarAdmin}>
            {admin ? (
              <>
                <span>🔓 Administração</span>
                <small>Sair</small>
              </>
            ) : (
              <span>🔒 Administração</span>
            )}
          </button>
        </div>
      </aside>
      <main className="conteudo">{renderPagina()}</main>
    </div>
  )
}

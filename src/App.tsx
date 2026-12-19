import { useEffect, useMemo, useState } from 'react'
import { acesso, type Perfil } from './data/acesso'
import { usandoSupabase } from './data/supabase/cliente'
import { Modal } from './components/Modal'
import { AlterarSenhaForm, EntrarForm } from './components/SenhaForms'
import { IndicadorSync } from './components/IndicadorSync'
import { MenuCelular } from './components/MenuCelular'
import { useAoVoltar } from './data/useAoVoltar'
import { useDados } from './data/useDados'
import { useEscala } from './data/useEscala'
import { useOcultos } from './data/useOcultos'
import { ContasPage } from './pages/ContasPage'
import { FornecedoresPage } from './pages/FornecedoresPage'
import { ContasMensaisPage } from './pages/ContasMensaisPage'
import { EscalaDiaPage } from './pages/escala/EscalaDiaPage'
import { CoberturaSemanaPage } from './pages/escala/CoberturaSemanaPage'
import { FuncionariosPage } from './pages/escala/FuncionariosPage'
import { IndisponibilidadesPage } from './pages/escala/IndisponibilidadesPage'
import { EscalaMensalPage } from './pages/escala/EscalaMensalPage'
import { FuncionamentoPage } from './pages/escala/FuncionamentoPage'
import { AnotacoesPage } from './pages/AnotacoesPage'
import { CaixaPage } from './pages/controle/CaixaPage'
import { EntregasPage } from './pages/controle/EntregasPage'
import { useControle } from './data/useControle'
import { precisaAtencao } from './utils/encomendas'
import { statusDaConta } from './utils/status'
import { coberturaDoDia, inicioDaSemana } from './utils/escala'
import { deslocarMes, hojeISO, mesAtual } from './utils/format'

type Pagina =
  | 'contas'
  | 'fornecedores'
  | 'contas-mensais'
  | 'escala-dia'
  | 'escala-mensal'
  | 'escala-semana'
  | 'funcionarios'
  | 'indisponibilidades'
  | 'funcionamento'
  | 'anotacoes'
  | 'caixa'
  | 'entregas'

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
  /** Nome na barra do celular */
  rotuloCurto: string
  icone: string
  itens: ItemMenu[]
}

const CHAVE_PAGINA = 'cavadas:pagina'

export function App() {
  const dados = useDados()
  const escala = useEscala()
  const filtroEscala = useOcultos()
  const controle = useControle()
  // Administração: com Supabase exige a senha guardada no banco; no modo local, basta clicar
  // Perfil de quem entrou (Administração ou desenvolvedor); null = sem senha
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const admin = perfil !== null
  const [verificandoAcesso, setVerificandoAcesso] = useState(true)
  const [modalSenha, setModalSenha] = useState<'entrar' | 'alterar' | null>(null)
  const [paginaSalva, setPagina] = useState<Pagina>(() => (localStorage.getItem(CHAVE_PAGINA) as Pagina) || 'contas')
  const pagina: Pagina = admin || PAGINAS_COMUM.includes(paginaSalva) ? paginaSalva : 'escala-dia'
  const [dataEscala, setDataEscala] = useState(hojeISO())

  useEffect(() => localStorage.setItem(CHAVE_PAGINA, paginaSalva), [paginaSalva])

  // Confere se a sessão de Administração salva ainda vale
  useEffect(() => {
    acesso
      .verificar()
      .then(setPerfil)
      .catch(() => setPerfil(null))
      .finally(() => setVerificandoAcesso(false))
  }, [])

  // Ao entrar ou sair da Administração, os dados visíveis mudam: recarrega
  const { recarregar: recarregarDados } = dados
  const { recarregar: recarregarEscala } = escala
  useEffect(() => {
    if (verificandoAcesso) return
    recarregarDados()
    recarregarEscala()
    controle.recarregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, verificandoAcesso, recarregarDados, recarregarEscala])

  // Contas mensais do mês atual e do próximo (para os avisos de vencimento ficarem certos)
  const { garantirContasMensais } = dados
  useEffect(() => {
    if (!admin || verificandoAcesso) return
    const mes = mesAtual()
    garantirContasMensais([mes, deslocarMes(mes, 1)]).catch(() => {})
  }, [admin, verificandoAcesso, garantirContasMensais])

  // Ao voltar para a aba, busca de novo os dados (podem ter mudado em outra aba ou aparelho)
  const { recarregar: recarregarControle } = controle
  useAoVoltar(() => {
    recarregarDados()
    recarregarEscala()
    recarregarControle()
  })

  // Erros não tratados (ex.: falha de conexão com o banco) aparecem para o usuário
  useEffect(() => {
    const aoFalhar = (e: PromiseRejectionEvent) => {
      const msg = e.reason instanceof Error ? e.reason.message : String(e.reason)
      alert('Não foi possível concluir a operação:\n' + msg)
    }
    window.addEventListener('unhandledrejection', aoFalhar)
    return () => window.removeEventListener('unhandledrejection', aoFalhar)
  }, [])

  function entrouNaAdministracao(p: Perfil) {
    setModalSenha(null)
    setPerfil(p)
    setAbertos((s) => new Set([...s, 'escala']))
  }

  async function alternarAdmin() {
    if (admin) {
      await acesso.sair()
      setPerfil(null)
      return
    }
    if (acesso.exigeSenha) setModalSenha('entrar')
    else {
      const p = await acesso.entrar('')
      if (p) entrouNaAdministracao(p)
    }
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
      rotuloCurto: 'Contas',
      icone: '💰',
      itens: [
        { id: 'contas', rotulo: 'Contas', alerta: alertasContas },
        { id: 'contas-mensais', rotulo: 'Contas mensais' },
        { id: 'fornecedores', rotulo: 'Credores' },
      ],
    },
    {
      id: 'controle',
      rotulo: 'Controle',
      rotuloCurto: 'Controle',
      icone: '🧾',
      itens: [
        { id: 'caixa', rotulo: 'Caixa' },
        { id: 'entregas', rotulo: 'Encomendas', alerta: controle.encomendas.filter(precisaAtencao).length },
      ],
    },
    {
      id: 'escala',
      rotulo: 'Escala',
      rotuloCurto: 'Escala',
      icone: '🗓',
      itens: [
        { id: 'escala-dia', rotulo: 'Escala diária', alerta: faltaHoje },
        { id: 'escala-mensal', rotulo: 'Escala mensal' },
        { id: 'escala-semana', rotulo: 'Cobertura da semana' },
        { id: 'funcionarios', rotulo: 'Funcionários' },
        { id: 'indisponibilidades', rotulo: 'Indisponibilidades' },
      ],
    },
  ]

  // Sem senha: só os itens liberados para consulta (grupos sem nenhum item somem)
  const grupos: GrupoMenu[] = admin
    ? todosGrupos
    : todosGrupos
        .map((g) => ({ ...g, itens: g.itens.filter((i) => PAGINAS_COMUM.includes(i.id)) }))
        .filter((g) => g.itens.length > 0)

  const grupoAtual = grupos.find((g) => g.itens.some((i) => i.id === pagina))?.id
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set(grupoAtual ? [grupoAtual] : []))
  // Só o grupo do módulo em uso fica expandido (ao trocar de módulo, os outros se fecham)
  useEffect(() => {
    if (grupoAtual) setAbertos(new Set([grupoAtual]))
  }, [grupoAtual])
  const alternarGrupo = (id: string) =>
    setAbertos((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const tituloPagina =
    pagina === 'anotacoes'
      ? 'Help Desk'
      : pagina === 'funcionamento'
        ? 'Funcionamento'
        : (todosGrupos.flatMap((g) => g.itens).find((i) => i.id === pagina)?.rotulo ?? '')

  // Sem senha, só aparecem os funcionários da categoria "Funcionário" e os turnos das semanas
  // liberadas pela Administração (no Supabase o banco já não envia os outros; aqui vale também para o modo local)
  const escalaVisivel = useMemo(() => {
    if (admin) return escala
    const visiveis = new Set(escala.funcionarios.filter((f) => f.categoria !== 'administrador').map((f) => f.id))
    return {
      ...escala,
      funcionarios: escala.funcionarios.filter((f) => visiveis.has(f.id)),
      indisponibilidades: escala.indisponibilidades.filter((i) => visiveis.has(i.funcionarioId)),
      turnos: escala.turnos.filter((t) => visiveis.has(t.funcionarioId) && escala.semanasLiberadas.has(inicioDaSemana(t.data))),
    }
  }, [admin, escala])

  function renderPagina() {
    if (verificandoAcesso || dados.carregando || escala.carregando || controle.carregando) return <p className="sub">Carregando…</p>
    const erro = dados.erro || escala.erro || controle.erro
    if (erro)
      return (
        <div className="aviso atrasada">
          ⚠ Não foi possível carregar os dados: {erro}{' '}
          <button
            className="btn link"
            onClick={() => {
              dados.recarregar()
              escala.recarregar()
              controle.recarregar()
            }}
          >
            Tentar de novo
          </button>
        </div>
      )
    switch (pagina) {
      case 'contas':
        return <ContasPage dados={dados} />
      case 'contas-mensais':
        return <ContasMensaisPage dados={dados} />
      case 'fornecedores':
        return <FornecedoresPage dados={dados} />
      case 'escala-dia':
        return (
          <EscalaDiaPage
            escala={escalaVisivel}
            filtro={admin ? filtroEscala : undefined}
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
            escala={escalaVisivel}
            filtro={admin ? filtroEscala : undefined}
            admin={admin}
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
        return <FuncionamentoPage escala={escala} voltar={() => setPagina('escala-dia')} />
      case 'caixa':
        return <CaixaPage controle={controle} />
      case 'entregas':
        return <EntregasPage controle={controle} somenteLeitura={!admin} />
      case 'anotacoes':
        return <AnotacoesPage perfil={perfil ?? 'admin'} />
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
          {admin && (
            <IndicadorSync
              onSincronizar={() => {
                dados.recarregar()
                escala.recarregar()
              }}
            />
          )}
          {admin && (
            <button className={`btn-notas ${pagina === 'anotacoes' ? 'ativo' : ''}`} onClick={() => setPagina('anotacoes')}>
              📝 Help Desk
            </button>
          )}
          {admin ? (
            <div className="btn-admin ativo">
              <span title={perfil === 'dev' ? 'Entrou com a senha de desenvolvedor' : undefined}>
                🔓 {perfil === 'dev' ? 'Desenvolvedor' : 'Administração'}
              </span>
              <span className="admin-acoes">
                {usandoSupabase && (
                  <button onClick={() => setModalSenha('alterar')} title="Alterar senha" aria-label="Alterar senha">
                    🔑
                  </button>
                )}
                <button onClick={alternarAdmin} className="admin-sair">
                  Sair
                </button>
              </span>
            </div>
          ) : (
            <button className="btn-admin" onClick={alternarAdmin}>
              <span>🔒 Administração</span>
            </button>
          )}
          <p className="creditos">2026 - v{__VERSAO__} - Desenvolvido por Armindo Neto</p>
        </div>
      </aside>
      <MenuCelular
        grupos={grupos}
        pagina={pagina}
        tituloPagina={tituloPagina}
        irPara={(id) => setPagina(id as Pagina)}
        perfil={perfil}
        entrar={alternarAdmin}
        sair={alternarAdmin}
        alterarSenha={() => setModalSenha('alterar')}
        sincronizar={() => {
          dados.recarregar()
          escala.recarregar()
        }}
      />
      <main className="conteudo">{renderPagina()}</main>

      <Modal titulo="Entrar na Administração" aberto={modalSenha === 'entrar'} onFechar={() => setModalSenha(null)}>
        <EntrarForm onEntrou={entrouNaAdministracao} />
      </Modal>
      <Modal titulo="Alterar senha da Administração" aberto={modalSenha === 'alterar'} onFechar={() => setModalSenha(null)}>
        <AlterarSenhaForm onAlterada={() => setModalSenha(null)} />
      </Modal>
    </div>
  )
}

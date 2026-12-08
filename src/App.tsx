import { useState } from 'react'
import { useDados } from './data/useDados'
import { ContasPage } from './pages/ContasPage'
import { FornecedoresPage } from './pages/FornecedoresPage'
import { statusDaConta } from './utils/status'

type Pagina = 'contas' | 'fornecedores'

export function App() {
  const dados = useDados()
  const [pagina, setPagina] = useState<Pagina>('contas')

  const alertas = dados.contas.filter((c) => {
    const s = statusDaConta(c)
    return s === 'atrasada' || s === 'proxima'
  }).length

  return (
    <div className="app">
      <aside className="menu">
        <div className="marca">
          <span className="marca-icone">🥖</span>
          <div>
            <strong>Cavadas</strong>
            <span>Padaria</span>
          </div>
        </div>
        <nav>
          <p className="menu-grupo">Contas e Fornecedores</p>
          <button className={pagina === 'contas' ? 'ativo' : ''} onClick={() => setPagina('contas')}>
            Contas a pagar
            {alertas > 0 && <span className="contador">{alertas}</span>}
          </button>
          <button className={pagina === 'fornecedores' ? 'ativo' : ''} onClick={() => setPagina('fornecedores')}>
            Fornecedores
          </button>
        </nav>
        <p className="menu-rodape">Dados salvos neste navegador</p>
      </aside>
      <main className="conteudo">
        {dados.carregando ? (
          <p className="sub">Carregando…</p>
        ) : pagina === 'contas' ? (
          <ContasPage dados={dados} />
        ) : (
          <FornecedoresPage dados={dados} />
        )}
      </main>
    </div>
  )
}

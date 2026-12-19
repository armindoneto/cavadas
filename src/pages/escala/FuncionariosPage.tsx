import { useMemo, useState, type FormEvent } from 'react'
import type { CategoriaFuncionario, Funcionario } from '../../types'
import type { DadosEscala } from '../../data/useEscala'
import { repo } from '../../data'
import { Modal } from '../../components/Modal'
import { hojeISO } from '../../utils/format'

export const NOME_CATEGORIA: Record<CategoriaFuncionario, string> = { funcionario: 'Funcionário', administrador: 'Administrador' }

export function FuncionariosPage({ escala }: { escala: DadosEscala }) {
  const { funcionarios, indisponibilidades, recarregar } = escala
  const [busca, setBusca] = useState('')
  const [mostrarInativos, setMostrarInativos] = useState(false)
  const [editando, setEditando] = useState<Funcionario | null>(null)
  const [modalAberto, setModalAberto] = useState(false)
  const hoje = hojeISO()

  const indispFuturas = useMemo(() => {
    const m = new Map<string, number>()
    indisponibilidades.filter((i) => !i.dataFim || i.dataFim >= hoje).forEach((i) => m.set(i.funcionarioId, (m.get(i.funcionarioId) ?? 0) + 1))
    return m
  }, [indisponibilidades, hoje])

  const lista = funcionarios.filter(
    (f) => (mostrarInativos || f.ativo) && f.nome.toLowerCase().includes(busca.toLowerCase()),
  )
  const qtdAtivos = funcionarios.filter((f) => f.ativo).length

  async function remover(f: Funcionario) {
    if (!confirm(`Remover "${f.nome}"? A escala e as indisponibilidades dele também serão apagadas.\n\nDica: para manter o histórico, use "Desativar".`)) return
    await repo.removerFuncionario(f.id)
    await recarregar()
  }

  async function alternarAtivo(f: Funcionario) {
    await repo.atualizarFuncionario(f.id, { ativo: !f.ativo })
    await recarregar()
  }

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Funcionários</h1>
          <p className="sub">{qtdAtivos} ativo(s)</p>
        </div>
        <button
          className="btn primario"
          onClick={() => {
            setEditando(null)
            setModalAberto(true)
          }}
        >
          + Novo funcionário
        </button>
      </header>

      <div className="barra-filtros">
        <input placeholder="Buscar por nome…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <label className="check">
          <input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} />
          Mostrar inativos
        </label>
      </div>

      {lista.length === 0 ? (
        <div className="vazio">{funcionarios.length === 0 ? 'Nenhum funcionário cadastrado ainda.' : 'Nenhum funcionário encontrado.'}</div>
      ) : (
        <table className="tabela cartoes-celular">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Função</th>
              <th>Categoria</th>
              <th>Situação</th>
              <th className="num">Indisponibilidades futuras</th>
              <th className="acoes"></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((f) => (
              <tr key={f.id} className={f.ativo ? '' : 'linha-inativa'}>
                <td className="cartao-titulo">{f.nome}</td>
                <td data-rotulo="Função">{f.cargo || <span className="sub">—</span>}</td>
                <td data-rotulo="Categoria">
                  <span className={`badge categoria-${f.categoria}`}>{NOME_CATEGORIA[f.categoria]}</span>
                </td>
                <td data-rotulo="Situação">
                  <span className={`badge ${f.ativo ? 'paga' : 'aberta'}`}>{f.ativo ? 'Ativo' : 'Inativo'}</span>
                </td>
                <td data-rotulo="Indisponibilidades futuras" className="num">{indispFuturas.get(f.id) ?? 0}</td>
                <td className="acoes">
                  <button
                    className="btn pequeno"
                    onClick={() => {
                      setEditando(f)
                      setModalAberto(true)
                    }}
                  >
                    Editar
                  </button>
                  <button className="btn pequeno" onClick={() => alternarAtivo(f)}>
                    {f.ativo ? 'Desativar' : 'Reativar'}
                  </button>
                  <button className="btn pequeno perigo" onClick={() => remover(f)}>
                    Remover
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Modal titulo={editando ? 'Editar funcionário' : 'Novo funcionário'} aberto={modalAberto} onFechar={() => setModalAberto(false)}>
        <FuncionarioForm
          key={editando?.id ?? 'novo'}
          funcionario={editando}
          onSalvo={async () => {
            await recarregar()
            setModalAberto(false)
          }}
        />
      </Modal>
    </section>
  )
}

function FuncionarioForm({ funcionario, onSalvo }: { funcionario: Funcionario | null; onSalvo: () => void }) {
  const [nome, setNome] = useState(funcionario?.nome ?? '')
  const [cargo, setCargo] = useState(funcionario?.cargo ?? '')
  const [categoria, setCategoria] = useState<CategoriaFuncionario | null>(funcionario?.categoria ?? null)
  const [erro, setErro] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return setErro('Informe o nome.')
    if (!categoria) return setErro('Escolha a categoria.')
    if (funcionario) {
      // Grava só o que mudou
      const mudancas: Partial<Funcionario> = {}
      if (nome.trim() !== funcionario.nome) mudancas.nome = nome.trim()
      if ((cargo.trim() || undefined) !== funcionario.cargo) mudancas.cargo = cargo.trim() || ''
      if (categoria !== funcionario.categoria) mudancas.categoria = categoria
      if (Object.keys(mudancas).length) await repo.atualizarFuncionario(funcionario.id, mudancas)
    } else await repo.criarFuncionario({ nome, cargo, categoria, ativo: true })
    onSalvo()
  }

  return (
    <form className="form" onSubmit={salvar}>
      <label>
        Nome
        <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Maria Souza" />
      </label>
      <label>
        Função <span className="sub">(opcional)</span>
        <input value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Ex.: Padeiro, Atendente, Caixa" />
      </label>
      <div className="campo-categoria">
        <span className="rotulo">Categoria</span>
        <div className="chips" role="radiogroup" aria-label="Categoria">
          {(['funcionario', 'administrador'] as CategoriaFuncionario[]).map((c) => (
            <button key={c} type="button" role="radio" aria-checked={categoria === c} className={`chip ${categoria === c ? 'ativo' : ''}`} onClick={() => setCategoria(c)}>
              {NOME_CATEGORIA[c]}
            </button>
          ))}
        </div>
        <span className="sub">
          {categoria === 'administrador'
            ? 'A escala dele aparece só na Administração.'
            : categoria === 'funcionario'
              ? 'A escala dele aparece também para quem consulta sem senha.'
              : 'Funcionários aparecem para quem consulta sem senha; administradores, só na Administração.'}
        </span>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <footer className="form-rodape">
        <button type="submit" className="btn primario">
          Salvar
        </button>
      </footer>
    </form>
  )
}

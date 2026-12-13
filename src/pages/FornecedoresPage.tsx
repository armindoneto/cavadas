import { useMemo, useState, type FormEvent } from 'react'
import type { Fornecedor } from '../types'
import type { Dados } from '../data/useDados'
import { repo } from '../data'
import { Modal } from '../components/Modal'
import { CategoriaSelect } from '../components/CategoriaSelect'

export function FornecedoresPage({ dados }: { dados: Dados }) {
  const { categorias, fornecedores, contas, recarregar } = dados
  const [busca, setBusca] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [editando, setEditando] = useState<Fornecedor | null>(null)
  const [modalAberto, setModalAberto] = useState(false)

  const nomeCategoria = useMemo(() => new Map(categorias.map((c) => [c.id, c.nome])), [categorias])
  const contasPorFornecedor = useMemo(() => {
    const m = new Map<string, number>()
    contas.forEach((c) => m.set(c.fornecedorId, (m.get(c.fornecedorId) ?? 0) + 1))
    return m
  }, [contas])

  const filtrados = fornecedores.filter(
    (f) =>
      f.nome.toLowerCase().includes(busca.toLowerCase()) &&
      (!filtroCategoria || f.categoriaId === filtroCategoria),
  )

  function abrirNovo() {
    setEditando(null)
    setModalAberto(true)
  }

  function abrirEdicao(f: Fornecedor) {
    setEditando(f)
    setModalAberto(true)
  }

  async function remover(f: Fornecedor) {
    if (!confirm(`Remover o credor "${f.nome}"?`)) return
    try {
      await repo.removerFornecedor(f.id)
      await recarregar()
    } catch (e) {
      alert((e as Error).message)
    }
  }

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Credores</h1>
          <p className="sub">{fornecedores.length} cadastrado(s)</p>
        </div>
        <button className="btn primario" onClick={abrirNovo}>
          + Novo credor
        </button>
      </header>

      <div className="barra-filtros">
        <input placeholder="Buscar por nome…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}>
          <option value="">Todas as categorias</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </div>

      {filtrados.length === 0 ? (
        <div className="vazio">
          {fornecedores.length === 0 ? 'Nenhum credor cadastrado ainda.' : 'Nenhum credor encontrado.'}
        </div>
      ) : (
        <table className="tabela cartoes-celular">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Categoria</th>
              <th className="num">Contas</th>
              <th className="acoes"></th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((f) => (
              <tr key={f.id}>
                <td className="cartao-titulo">{f.nome}</td>
                <td data-rotulo="Categoria">
                  <span className="tag">{nomeCategoria.get(f.categoriaId) ?? '—'}</span>
                </td>
                <td data-rotulo="Contas" className="num">{contasPorFornecedor.get(f.id) ?? 0}</td>
                <td className="acoes">
                  <button className="btn pequeno" onClick={() => abrirEdicao(f)}>
                    Editar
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

      <Modal
        titulo={editando ? 'Editar credor' : 'Novo credor'}
        aberto={modalAberto}
        onFechar={() => setModalAberto(false)}
      >
        <FornecedorForm
          key={editando?.id ?? 'novo'}
          dados={dados}
          fornecedor={editando}
          onSalvo={() => setModalAberto(false)}
        />
      </Modal>
    </section>
  )
}

interface FormProps {
  dados: Dados
  fornecedor: Fornecedor | null
  onSalvo: (f: Fornecedor) => void
}

export function FornecedorForm({ dados, fornecedor, onSalvo }: FormProps) {
  const [nome, setNome] = useState(fornecedor?.nome ?? '')
  const [categoriaId, setCategoriaId] = useState(fornecedor?.categoriaId ?? '')
  const [erro, setErro] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return setErro('Informe o nome do credor.')
    if (!categoriaId) return setErro('Selecione ou crie uma categoria.')
    const salvo = fornecedor
      ? await repo.atualizarFornecedor(fornecedor.id, { nome: nome.trim(), categoriaId })
      : await repo.criarFornecedor({ nome, categoriaId })
    await dados.recarregar()
    onSalvo(salvo)
  }

  return (
    <form className="form" onSubmit={salvar}>
      <label>
        Nome
        <input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Moinho São Jorge, Companhia de Energia" />
      </label>
      <label>
        Categoria
        <CategoriaSelect
          categorias={dados.categorias}
          valor={categoriaId}
          onChange={setCategoriaId}
          onCategoriaCriada={dados.recarregar}
        />
      </label>
      {erro && <p className="erro">{erro}</p>}
      <footer className="form-rodape">
        <button type="submit" className="btn primario">
          Salvar
        </button>
      </footer>
    </form>
  )
}

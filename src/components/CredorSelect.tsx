import { useState } from 'react'
import type { Dados } from '../data/useDados'
import { repo } from '../data'
import { CategoriaSelect } from './CategoriaSelect'

const NOVO = '__novo__'

/** Seleção de credor, com opção de cadastrar um novo na hora. */
export function CredorSelect({ dados, valor, onChange }: { dados: Dados; valor: string; onChange: (id: string) => void }) {
  const [criando, setCriando] = useState(false)
  const [nome, setNome] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [erro, setErro] = useState('')

  async function criar() {
    if (!nome.trim() || !categoriaId) return setErro('Informe nome e categoria do novo credor.')
    const novo = await repo.criarFornecedor({ nome, categoriaId })
    await dados.recarregar()
    onChange(novo.id)
    setCriando(false)
    setNome('')
    setErro('')
  }

  if (criando)
    return (
      <div className="sub-form">
        <input placeholder="Nome do novo credor" value={nome} onChange={(e) => setNome(e.target.value)} autoFocus />
        <CategoriaSelect categorias={dados.categorias} valor={categoriaId} onChange={setCategoriaId} onCategoriaCriada={dados.recarregar} />
        {erro && <p className="erro">{erro}</p>}
        <div className="linha-inline">
          <button type="button" className="btn primario pequeno" onClick={criar}>
            Cadastrar credor
          </button>
          <button type="button" className="btn link" onClick={() => setCriando(false)}>
            Escolher credor existente
          </button>
        </div>
      </div>
    )

  return (
    <select value={valor} onChange={(e) => (e.target.value === NOVO ? setCriando(true) : onChange(e.target.value))}>
      <option value="" disabled>
        Selecione o credor
      </option>
      {dados.fornecedores.map((f) => (
        <option key={f.id} value={f.id}>
          {f.nome}
        </option>
      ))}
      <option value={NOVO}>+ Cadastrar novo credor…</option>
    </select>
  )
}

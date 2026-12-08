import { useState } from 'react'
import type { Categoria } from '../types'
import { repo } from '../data'

interface Props {
  categorias: Categoria[]
  valor: string
  onChange: (categoriaId: string) => void
  /** Chamado após criar uma categoria, para recarregar a lista */
  onCategoriaCriada: () => Promise<void> | void
}

const NOVA = '__nova__'

/** Seleção de categoria com opção de criar uma nova na hora. */
export function CategoriaSelect({ categorias, valor, onChange, onCategoriaCriada }: Props) {
  const [criando, setCriando] = useState(false)
  const [nome, setNome] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvarNova() {
    if (!nome.trim()) return
    setSalvando(true)
    try {
      const cat = await repo.criarCategoria({ nome })
      await onCategoriaCriada()
      onChange(cat.id)
      setNome('')
      setCriando(false)
    } finally {
      setSalvando(false)
    }
  }

  if (criando) {
    return (
      <div className="linha-inline">
        <input
          autoFocus
          placeholder="Nome da nova categoria"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              salvarNova()
            }
            if (e.key === 'Escape') {
              e.preventDefault() // evita fechar o modal
              setCriando(false)
            }
          }}
        />
        <button type="button" className="btn primario" onClick={salvarNova} disabled={salvando || !nome.trim()}>
          Criar
        </button>
        <button type="button" className="btn" onClick={() => setCriando(false)}>
          Cancelar
        </button>
      </div>
    )
  }

  return (
    <select
      value={valor}
      onChange={(e) => (e.target.value === NOVA ? setCriando(true) : onChange(e.target.value))}
      required
    >
      <option value="" disabled>
        Selecione uma categoria
      </option>
      {categorias.map((c) => (
        <option key={c.id} value={c.id}>
          {c.nome}
        </option>
      ))}
      <option value={NOVA}>+ Nova categoria…</option>
    </select>
  )
}

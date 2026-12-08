import { useCallback, useEffect, useState } from 'react'
import type { Categoria, Conta, Fornecedor } from '../types'
import { repo } from '.'

export function useDados() {
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([])
  const [contas, setContas] = useState<Conta[]>([])
  const [carregando, setCarregando] = useState(true)

  const recarregar = useCallback(async () => {
    const [cats, forns, cts] = await Promise.all([
      repo.listarCategorias(),
      repo.listarFornecedores(),
      repo.listarContas(),
    ])
    setCategorias(cats)
    setFornecedores(forns)
    setContas(cts)
    setCarregando(false)
  }, [])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  return { categorias, fornecedores, contas, carregando, recarregar }
}

export type Dados = ReturnType<typeof useDados>

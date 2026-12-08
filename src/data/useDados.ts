import { useCallback, useEffect, useState } from 'react'
import type { Categoria, Conta, Fornecedor } from '../types'
import { repo } from '.'

export function useDados() {
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([])
  const [contas, setContas] = useState<Conta[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const recarregar = useCallback(async () => {
    try {
      const [cats, forns, cts] = await Promise.all([
        repo.listarCategorias(),
        repo.listarFornecedores(),
        repo.listarContas(),
      ])
      setCategorias(cats)
      setFornecedores(forns)
      setContas(cts)
      setErro('')
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setCarregando(false)
    }
  }, [])

  useEffect(() => {
    recarregar()
  }, [recarregar])

  return { categorias, fornecedores, contas, carregando, erro, recarregar }
}

export type Dados = ReturnType<typeof useDados>

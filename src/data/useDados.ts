import { useCallback, useEffect, useState } from 'react'
import type { Categoria, Conta, Fornecedor, Recorrencia } from '../types'
import { repo } from '.'

export function useDados() {
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([])
  const [contas, setContas] = useState<Conta[]>([])
  const [recorrencias, setRecorrencias] = useState<Recorrencia[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const recarregar = useCallback(async () => {
    try {
      const [cats, forns, cts, recs] = await Promise.all([
        repo.listarCategorias(),
        repo.listarFornecedores(),
        repo.listarContas(),
        repo.listarRecorrencias(),
      ])
      setCategorias(cats)
      setFornecedores(forns)
      setContas(cts)
      setRecorrencias(recs)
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

  /** Cria as contas mensais que faltam nos meses informados (e recarrega se criou alguma). */
  const garantirContasMensais = useCallback(
    async (meses: string[]) => {
      if ((await repo.gerarContasRecorrentes(meses)) > 0) await recarregar()
    },
    [recarregar],
  )

  return { categorias, fornecedores, contas, recorrencias, carregando, erro, recarregar, garantirContasMensais }
}

export type Dados = ReturnType<typeof useDados>

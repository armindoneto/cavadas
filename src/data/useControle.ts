import { useCallback, useEffect, useState } from 'react'
import type { CaixaDia, CaixaRetirada, Encomenda } from '../types'
import { repo } from '.'

export function useControle() {
  const [encomendas, setEncomendas] = useState<Encomenda[]>([])
  const [caixaDias, setCaixaDias] = useState<CaixaDia[]>([])
  const [retiradas, setRetiradas] = useState<CaixaRetirada[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const recarregar = useCallback(async () => {
    try {
      const [e, d, r] = await Promise.all([repo.listarEncomendas(), repo.listarCaixaDias(), repo.listarRetiradas()])
      setEncomendas(e)
      setCaixaDias(d)
      setRetiradas(r.sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm.localeCompare(b.criadoEm)))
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

  return { encomendas, caixaDias, retiradas, carregando, erro, recarregar }
}

export type DadosControle = ReturnType<typeof useControle>

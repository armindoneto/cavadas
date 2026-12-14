import { useCallback, useEffect, useState } from 'react'
import type { Encomenda } from '../types'
import { repo } from '.'

export function useControle() {
  const [encomendas, setEncomendas] = useState<Encomenda[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const recarregar = useCallback(async () => {
    try {
      setEncomendas(await repo.listarEncomendas())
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

  return { encomendas, carregando, erro, recarregar }
}

export type DadosControle = ReturnType<typeof useControle>

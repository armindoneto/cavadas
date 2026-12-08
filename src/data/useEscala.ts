import { useCallback, useEffect, useState } from 'react'
import type { ConfigEscala, Funcionario, Indisponibilidade, Turno } from '../types'
import { repo } from '.'
import { CONFIG_PADRAO } from './localEscalaRepository'

export function useEscala() {
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([])
  const [indisponibilidades, setIndisponibilidades] = useState<Indisponibilidade[]>([])
  const [turnos, setTurnos] = useState<Turno[]>([])
  const [config, setConfig] = useState<ConfigEscala>(CONFIG_PADRAO)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const recarregar = useCallback(async () => {
    try {
      const [f, i, t, c] = await Promise.all([
        repo.listarFuncionarios(),
        repo.listarIndisponibilidades(),
        repo.listarTurnos(),
        repo.obterConfigEscala(),
      ])
      setFuncionarios(f)
      setIndisponibilidades(i)
      setTurnos(t)
      setConfig(c)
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

  return { funcionarios, indisponibilidades, turnos, config, carregando, erro, recarregar }
}

export type DadosEscala = ReturnType<typeof useEscala>

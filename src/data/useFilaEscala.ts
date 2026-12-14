import { useCallback, useEffect, useRef, useState } from 'react'
import { repo } from '.'

interface Pendente {
  funcionarioId: string
  data: string
  adicionar: Set<number>
  remover: Set<number>
}

const chave = (funcionarioId: string, data: string) => `${funcionarioId}|${data}`

/**
 * Fila de gravação das horas da escala.
 *
 * - A tela muda na hora (`horasNaTela`), sem esperar o banco.
 * - As mudanças são enviadas uma de cada vez, em ordem, para que cliques rápidos não se atropelem.
 * - Mudanças ainda não enviadas para o mesmo funcionário/dia são somadas
 *   (preencher e desfazer a mesma hora se anulam).
 */
export function useFilaEscala(recarregar: () => Promise<void>) {
  // Horas mostradas enquanto há gravações pendentes (funcionário|dia → horas)
  const [sobreposicao, setSobreposicao] = useState<Map<string, Set<number>>>(new Map())
  const [ocupada, setOcupada] = useState(false)
  const pendentes = useRef(new Map<string, Pendente>())
  const rodando = useRef(false)

  const processar = useCallback(async () => {
    if (rodando.current) return
    rodando.current = true
    setOcupada(true)
    let falhou = false
    try {
      while (pendentes.current.size) {
        const [k, p] = pendentes.current.entries().next().value as [string, Pendente]
        pendentes.current.delete(k)
        if (!p.adicionar.size && !p.remover.size) continue
        await repo.alterarHorasDoDia(p.funcionarioId, p.data, { adicionar: [...p.adicionar], remover: [...p.remover] })
      }
    } catch (e) {
      falhou = true
      pendentes.current.clear()
      alert('Não foi possível salvar a escala:\n' + (e as Error).message + '\n\nA tela vai mostrar o que está salvo.')
    }
    try {
      await recarregar()
    } finally {
      rodando.current = false
      if (pendentes.current.size && !falhou) {
        processar() // chegaram cliques enquanto recarregava
      } else {
        setSobreposicao(new Map())
        setOcupada(false)
      }
    }
  }, [recarregar])

  /** Aplica a mudança na tela e coloca na fila de gravação. `atuais` = horas que a tela mostra agora. */
  const alterar = useCallback(
    (funcionarioId: string, data: string, atuais: Set<number>, mudanca: { adicionar?: number[]; remover?: number[] }) => {
      const k = chave(funcionarioId, data)
      const { adicionar = [], remover = [] } = mudanca
      setSobreposicao((anterior) => {
        const novas = new Set(anterior.get(k) ?? atuais)
        adicionar.forEach((h) => novas.add(h))
        remover.forEach((h) => novas.delete(h))
        return new Map(anterior).set(k, novas)
      })
      const p = pendentes.current.get(k) ?? { funcionarioId, data, adicionar: new Set(), remover: new Set() }
      adicionar.forEach((h) => {
        p.remover.delete(h)
        p.adicionar.add(h)
      })
      remover.forEach((h) => {
        p.adicionar.delete(h)
        p.remover.add(h)
      })
      pendentes.current.set(k, p)
      processar()
    },
    [processar],
  )

  const horasNaTela = useCallback(
    (funcionarioId: string, data: string, doBanco: Set<number>) => sobreposicao.get(chave(funcionarioId, data)) ?? doBanco,
    [sobreposicao],
  )

  // Avisa ao fechar a página com gravações pendentes
  useEffect(() => {
    if (!ocupada) return
    const antes = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', antes)
    return () => window.removeEventListener('beforeunload', antes)
  }, [ocupada])

  return { alterar, horasNaTela, salvando: ocupada }
}

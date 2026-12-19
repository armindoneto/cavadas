import { useCallback, useState } from 'react'

const CHAVE = 'cavadas:escala-ocultos'

function lerOcultos(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? '[]')
    return new Set(Array.isArray(v) ? v : [])
  } catch {
    return new Set()
  }
}

/**
 * Funcionários ocultos na Escala diária e na Escala mensal (filtro da Administração).
 * Comum às duas páginas e guardado neste aparelho.
 */
export function useOcultos() {
  const [ocultos, setOcultos] = useState<Set<string>>(lerOcultos)
  const gravar = useCallback((n: Set<string>) => {
    localStorage.setItem(CHAVE, JSON.stringify([...n]))
    setOcultos(n)
  }, [])
  const definir = useCallback(
    (id: string, oculto: boolean) => {
      const n = new Set(lerOcultos())
      if (oculto) n.add(id)
      else n.delete(id)
      gravar(n)
    },
    [gravar],
  )
  const mostrarTodos = useCallback(() => gravar(new Set()), [gravar])
  return { ocultos, definir, mostrarTodos }
}

export type FiltroEscala = ReturnType<typeof useOcultos>

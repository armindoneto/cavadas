import { useEffect, useRef } from 'react'

/**
 * Chama `recarregar` quando o usuário volta para esta aba/janela (ou quando outra aba
 * altera os dados locais), para não trabalhar em cima de uma tela desatualizada.
 * Limita a uma recarga a cada poucos segundos.
 */
export function useAoVoltar(recarregar: () => unknown, intervaloMinimoMs = 3000) {
  const ultima = useRef(Date.now())
  const fn = useRef(recarregar)
  fn.current = recarregar

  useEffect(() => {
    const talvezRecarregar = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - ultima.current < intervaloMinimoMs) return
      ultima.current = Date.now()
      fn.current()
    }
    // Modo local: outra aba gravou no localStorage
    const aoMudarStorage = (e: StorageEvent) => {
      if (e.key?.startsWith('cavadas:') && e.key !== 'cavadas:pagina') fn.current()
    }
    document.addEventListener('visibilitychange', talvezRecarregar)
    window.addEventListener('focus', talvezRecarregar)
    window.addEventListener('storage', aoMudarStorage)
    return () => {
      document.removeEventListener('visibilitychange', talvezRecarregar)
      window.removeEventListener('focus', talvezRecarregar)
      window.removeEventListener('storage', aoMudarStorage)
    }
  }, [intervaloMinimoMs])
}

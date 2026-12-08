import { useEffect, type ReactNode } from 'react'

interface Props {
  titulo: string
  aberto: boolean
  onFechar: () => void
  children: ReactNode
}

export function Modal({ titulo, aberto, onFechar, children }: Props) {
  useEffect(() => {
    if (!aberto) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onFechar()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [aberto, onFechar])

  if (!aberto) return null
  return (
    <div className="modal-fundo" onMouseDown={onFechar}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo} onMouseDown={(e) => e.stopPropagation()}>
        <header className="modal-topo">
          <h2>{titulo}</h2>
          <button className="btn-icone" onClick={onFechar} aria-label="Fechar">×</button>
        </header>
        {children}
      </div>
    </div>
  )
}

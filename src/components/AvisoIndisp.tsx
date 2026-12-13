import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Indisponibilidade } from '../types'
import { listaDiasSemana } from '../utils/escala'

/**
 * Sinal "!" com um balão explicando as indisponibilidades do dia.
 * Computador: aparece ao passar o mouse. Celular: toque no sinal abre/fecha.
 */
export function AvisoIndisp({ indisps }: { indisps: Indisponibilidade[] }) {
  const [aberto, setAberto] = useState(false)
  const [fixo, setFixo] = useState(false) // aberto por clique/toque (não fecha ao tirar o mouse)
  const [pos, setPos] = useState<{ x: number; y: number; abaixo: boolean } | null>(null)
  const botao = useRef<HTMLButtonElement>(null)

  function posicionar() {
    const r = botao.current?.getBoundingClientRect()
    if (!r) return
    const abaixo = r.top < 140 // perto do topo da tela: balão para baixo
    const x = Math.min(Math.max(r.left + r.width / 2, 130), window.innerWidth - 130)
    setPos({ x, y: abaixo ? r.bottom + 8 : r.top - 8, abaixo })
  }

  function abrir() {
    posicionar()
    setAberto(true)
  }

  // Fecha ao tocar/clicar fora, rolar a tela ou apertar Esc
  useEffect(() => {
    if (!aberto) return
    const fechar = () => {
      setAberto(false)
      setFixo(false)
    }
    const foraDoBotao = (e: Event) => {
      if (!botao.current?.contains(e.target as Node)) fechar()
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && fechar()
    document.addEventListener('pointerdown', foraDoBotao)
    window.addEventListener('scroll', fechar, true)
    window.addEventListener('resize', fechar)
    window.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', foraDoBotao)
      window.removeEventListener('scroll', fechar, true)
      window.removeEventListener('resize', fechar)
      window.removeEventListener('keydown', esc)
    }
  }, [aberto])

  function aoClicar(e: MouseEvent) {
    e.stopPropagation() // não abre a Escala diária ao tocar no sinal
    if (aberto && fixo) {
      setAberto(false)
      setFixo(false)
    } else {
      setFixo(true)
      abrir()
    }
  }

  return (
    <>
      <button
        ref={botao}
        type="button"
        className="aviso-indisp"
        title="" // evita a dica padrão da célula por cima do balão
        aria-label="Ver indisponibilidade"
        onClick={aoClicar}
        onMouseEnter={abrir}
        onMouseLeave={() => !fixo && setAberto(false)}
      >
        !
      </button>
      {aberto &&
        pos &&
        createPortal(
          <div
            className={`balao-indisp ${pos.abaixo ? 'abaixo' : ''}`}
            style={{ left: pos.x, top: pos.y }}
            role="tooltip"
          >
            {indisps.map((i) => (
              <div key={i.id} className="balao-item">
                <strong>{i.diaInteiro ? 'Indisponível o dia inteiro' : `Indisponível das ${i.horaInicio} às ${i.horaFim}`}</strong>
                {i.diasSemana?.length ? <span>Toda {listaDiasSemana(i.diasSemana)}</span> : null}
                {i.motivo && <span>{i.motivo}</span>}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}

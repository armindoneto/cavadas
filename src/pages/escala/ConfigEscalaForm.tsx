import { useState, type FormEvent } from 'react'
import type { DadosEscala } from '../../data/useEscala'
import { repo } from '../../data'

export function ConfigEscalaForm({ escala, onSalvo }: { escala: DadosEscala; onSalvo: () => void }) {
  const [abertura, setAbertura] = useState(escala.config.abertura)
  const [fechamento, setFechamento] = useState(escala.config.fechamento)
  const [minimo, setMinimo] = useState(escala.config.minimoPorHora)
  const [erro, setErro] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (fechamento <= abertura) return setErro('O fechamento deve ser depois da abertura.')
    await repo.salvarConfigEscala({ abertura, fechamento, minimoPorHora: Math.max(0, minimo) })
    await escala.recarregar()
    onSalvo()
  }

  const opcoes = Array.from({ length: 25 }, (_, h) => h)
  return (
    <form className="form" onSubmit={salvar}>
      <div className="grade-2">
        <label>
          Abertura
          <select value={abertura} onChange={(e) => setAbertura(Number(e.target.value))}>
            {opcoes.slice(0, 24).map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>
        </label>
        <label>
          Fechamento
          <select value={fechamento} onChange={(e) => setFechamento(Number(e.target.value))}>
            {opcoes.slice(1).map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Mínimo de funcionários por hora
        <input type="number" min={0} max={50} value={minimo} onChange={(e) => setMinimo(Number(e.target.value))} />
      </label>
      {erro && <p className="erro">{erro}</p>}
      <footer className="form-rodape">
        <button type="submit" className="btn primario">
          Salvar
        </button>
      </footer>
    </form>
  )
}

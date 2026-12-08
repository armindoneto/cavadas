import { useState, type FormEvent } from 'react'
import type { DadosEscala } from '../../data/useEscala'
import { repo } from '../../data'
import { horaCurta, horaTexto, minimoNaHora } from '../../utils/escala'

export function ConfigEscalaForm({ escala, onSalvo }: { escala: DadosEscala; onSalvo: () => void }) {
  const { config } = escala
  const [abertura, setAbertura] = useState(config.abertura)
  const [fechamento, setFechamento] = useState(config.fechamento)
  const [minimoPadrao, setMinimoPadrao] = useState(config.minimoPadrao)
  // Guarda o mínimo de todas as horas (0–23), para não perder valores ao mudar o horário de funcionamento
  const [minimos, setMinimos] = useState<Record<number, number>>(() =>
    Object.fromEntries(Array.from({ length: 24 }, (_, h) => [h, minimoNaHora(config, h)])),
  )
  const [faixa, setFaixa] = useState({ de: config.abertura, ate: config.fechamento, valor: config.minimoPadrao })
  const [erro, setErro] = useState('')

  const horas = Array.from({ length: Math.max(0, fechamento - abertura) }, (_, i) => abertura + i)
  const definir = (h: number, v: number) => setMinimos((m) => ({ ...m, [h]: Math.max(0, Math.min(50, v || 0)) }))

  function aplicarFaixa() {
    setMinimos((m) => {
      const n = { ...m }
      for (let h = faixa.de; h < faixa.ate; h++) n[h] = Math.max(0, faixa.valor)
      return n
    })
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (fechamento <= abertura) return setErro('O fechamento deve ser depois da abertura.')
    // Salva apenas os valores diferentes do padrão
    const proprios = Object.fromEntries(Object.entries(minimos).filter(([, v]) => v !== minimoPadrao)) as Record<number, number>
    await repo.salvarConfigEscala({ abertura, fechamento, minimoPadrao: Math.max(0, minimoPadrao), minimos: proprios })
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
                {horaTexto(h)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Fechamento
          <select value={fechamento} onChange={(e) => setFechamento(Number(e.target.value))}>
            {opcoes.slice(1).map((h) => (
              <option key={h} value={h}>
                {horaTexto(h)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div>
        <p className="rotulo-campo">Mínimo de funcionários em cada hora</p>
        <div className="faixa">
          <span>Das</span>
          <select value={faixa.de} onChange={(e) => setFaixa({ ...faixa, de: Number(e.target.value) })}>
            {horas.map((h) => (
              <option key={h} value={h}>
                {horaTexto(h)}
              </option>
            ))}
          </select>
          <span>às</span>
          <select value={faixa.ate} onChange={(e) => setFaixa({ ...faixa, ate: Number(e.target.value) })}>
            {horas.map((h) => (
              <option key={h + 1} value={h + 1}>
                {horaTexto(h + 1)}
              </option>
            ))}
          </select>
          <span>=</span>
          <input
            type="number"
            min={0}
            max={50}
            value={faixa.valor}
            onChange={(e) => setFaixa({ ...faixa, valor: Number(e.target.value) })}
          />
          <button type="button" className="btn pequeno" onClick={aplicarFaixa}>
            Aplicar
          </button>
        </div>

        <div className="grade-minimos">
          {horas.map((h) => (
            <label key={h} className={minimos[h] === 0 ? 'zero' : ''}>
              <span>{horaCurta(h)}</span>
              <div className="contador-num">
                <button type="button" onClick={() => definir(h, minimos[h] - 1)} aria-label={`Diminuir ${horaCurta(h)}`}>
                  −
                </button>
                <input type="number" min={0} max={50} value={minimos[h]} onChange={(e) => definir(h, Number(e.target.value))} />
                <button type="button" onClick={() => definir(h, minimos[h] + 1)} aria-label={`Aumentar ${horaCurta(h)}`}>
                  +
                </button>
              </div>
            </label>
          ))}
        </div>
      </div>

      <label>
        Mínimo padrão <span className="sub">(usado em horas novas, se o horário de funcionamento aumentar)</span>
        <input type="number" min={0} max={50} value={minimoPadrao} onChange={(e) => setMinimoPadrao(Number(e.target.value))} />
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

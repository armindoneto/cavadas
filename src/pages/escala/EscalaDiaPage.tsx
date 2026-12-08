import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { DadosEscala } from '../../data/useEscala'
import { repo } from '../../data'
import { Modal } from '../../components/Modal'
import { formatarData, hojeISO } from '../../utils/format'
import {
  coberturaDoDia,
  cobreHora,
  deslocarDia,
  horaCurta,
  horasDoDia,
  horasEscaladas,
  horasParaIntervalos,
  indisponibilidadesNoDia,
  nomeDiaSemana,
} from '../../utils/escala'
import { IndisponibilidadeForm } from './IndisponibilidadesPage'
import { ConfigEscalaForm } from './ConfigEscalaForm'

interface Props {
  escala: DadosEscala
  data: string
  setData: (d: string) => void
  /** Usuário comum: apenas visualiza a escala */
  somenteLeitura?: boolean
}

interface Arraste {
  funcionarioId: string
  modo: 'adicionar' | 'remover'
  inicio: number
  atual: number
}

export function EscalaDiaPage({ escala, data, setData, somenteLeitura = false }: Props) {
  const { funcionarios, turnos, indisponibilidades, config, recarregar } = escala
  const [arraste, setArraste] = useState<Arraste | null>(null)
  const [modal, setModal] = useState<'turno' | 'indisp' | 'config' | 'copiar' | null>(null)
  const hoje = hojeISO()

  const ativos = useMemo(() => funcionarios.filter((f) => f.ativo), [funcionarios])
  const horas = horasDoDia(config)

  const linhas = useMemo(
    () =>
      ativos.map((f) => {
        const indisps = indisponibilidadesNoDia(indisponibilidades, f.id, data)
        const escaladas = horasEscaladas(turnos, f.id, data)
        const indispHoras = new Set(horas.filter((h) => indisps.some((i) => cobreHora(i, h))))
        return { f, indisps, escaladas, indispHoras }
      }),
    [ativos, indisponibilidades, turnos, data, horas],
  )

  const cobertura = useMemo(
    () => coberturaDoDia(data, funcionarios, turnos, indisponibilidades, config),
    [data, funcionarios, turnos, indisponibilidades, config],
  )
  const horasComFalta = cobertura.filter((c) => c.falta > 0)
  const horasSemGente = cobertura.filter((c) => c.disponiveis < c.minimo)

  const salvarHoras = useCallback(
    async (funcionarioId: string, novas: Set<number>) => {
      await repo.definirTurnosDoDia(funcionarioId, data, horasParaIntervalos(novas))
      await recarregar()
    },
    [data, recarregar],
  )

  // Finaliza o arraste ao soltar o mouse em qualquer lugar
  useEffect(() => {
    if (!arraste) return
    const soltar = () => {
      const linha = linhas.find((l) => l.f.id === arraste.funcionarioId)
      setArraste(null)
      if (!linha) return
      const [a, b] = [Math.min(arraste.inicio, arraste.atual), Math.max(arraste.inicio, arraste.atual)]
      const novas = new Set(linha.escaladas)
      for (let h = a; h <= b; h++) {
        if (arraste.modo === 'adicionar' && !linha.indispHoras.has(h)) novas.add(h)
        if (arraste.modo === 'remover') novas.delete(h)
      }
      salvarHoras(arraste.funcionarioId, novas)
    }
    window.addEventListener('mouseup', soltar)
    return () => window.removeEventListener('mouseup', soltar)
  }, [arraste, linhas, salvarHoras])

  const noArraste = (fid: string, h: number) =>
    arraste?.funcionarioId === fid && h >= Math.min(arraste.inicio, arraste.atual) && h <= Math.max(arraste.inicio, arraste.atual)

  async function limparDia() {
    if (!confirm(`Apagar toda a escala de ${formatarData(data)}?`)) return
    for (const l of linhas) if (l.escaladas.size) await repo.definirTurnosDoDia(l.f.id, data, [])
    await recarregar()
  }

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Escala do dia</h1>
          <p className="sub">
            {somenteLeitura
              ? 'Visualização da escala. Para alterar, acesse a Administração.'
              : 'Clique ou arraste nas horas para escalar. Arraste sobre horas já escaladas para remover.'}
          </p>
        </div>
        {!somenteLeitura && (
        <div className="botoes">
          <button className="btn" onClick={() => setModal('config')}>
            ⚙ Horários e mínimo
          </button>
          <button className="btn" onClick={() => setModal('indisp')} disabled={!ativos.length}>
            + Indisponibilidade
          </button>
          <button className="btn primario" onClick={() => setModal('turno')} disabled={!ativos.length}>
            + Escalar turno
          </button>
        </div>
        )}
      </header>

      <div className="seletor-mes">
        <button className="btn" onClick={() => setData(deslocarDia(data, -1))} aria-label="Dia anterior">
          ‹
        </button>
        <strong>
          {nomeDiaSemana(data)}, {formatarData(data)}
        </strong>
        <button className="btn" onClick={() => setData(deslocarDia(data, 1))} aria-label="Próximo dia">
          ›
        </button>
        <input type="date" value={data} onChange={(e) => e.target.value && setData(e.target.value)} />
        {data !== hoje && (
          <button className="btn link" onClick={() => setData(hoje)}>
            Hoje
          </button>
        )}
        <span className="espaco" />
        {!somenteLeitura && (
          <>
            <button className="btn pequeno" onClick={() => setModal('copiar')} disabled={!ativos.length}>
              Copiar de outro dia
            </button>
            <button className="btn pequeno perigo" onClick={limparDia} disabled={!linhas.some((l) => l.escaladas.size)}>
              Limpar dia
            </button>
          </>
        )}
      </div>

      {ativos.length === 0 ? (
        <div className="vazio">
          {somenteLeitura ? 'Nenhum funcionário cadastrado.' : 'Cadastre funcionários no menu Escala → Funcionários para montar a escala.'}
        </div>
      ) : (
        <>
          <div className="cartoes">
            <div className={`cartao ${horasComFalta.length ? 'atrasada' : 'paga'}`}>
              <span className="cartao-rotulo">Horas com falta de pessoal</span>
              <strong>{horasComFalta.length ? `${horasComFalta.length} hora(s)` : 'Nenhuma'}</strong>
              <span className="sub">Comparado ao mínimo de cada hora</span>
            </div>
            <div className={`cartao ${horasSemGente.length ? 'atrasada' : ''}`}>
              <span className="cartao-rotulo">Horas sem gente disponível suficiente</span>
              <strong>{horasSemGente.length ? `${horasSemGente.length} hora(s)` : 'Nenhuma'}</strong>
              <span className="sub">Mesmo escalando todos os disponíveis</span>
            </div>
            <div className="cartao">
              <span className="cartao-rotulo">Escalados no dia</span>
              <strong>
                {linhas.filter((l) => l.escaladas.size).length} de {ativos.length}
              </strong>
              <span className="sub">{linhas.reduce((s, l) => s + l.escaladas.size, 0)} horas no total</span>
            </div>
            <div className={`cartao ${linhas.some((l) => l.indisps.length) ? 'proxima' : ''}`}>
              <span className="cartao-rotulo">Indisponíveis hoje</span>
              <strong>{linhas.filter((l) => l.indisps.length).length} funcionário(s)</strong>
              <span className="sub">{linhas.filter((l) => l.indisps.some((i) => i.diaInteiro)).length} o dia inteiro</span>
            </div>
          </div>

          {horasComFalta.length > 0 && (
            <div className="aviso atrasada">
              ⚠ Falta de pessoal em:{' '}
              {horasComFalta.map((c) => `${horaCurta(c.hora)} (faltam ${c.falta})`).join(' · ')}
            </div>
          )}

          <div className="grade-escala-wrap">
            <table className={`grade-escala ${somenteLeitura ? 'leitura' : ''}`}>
              <thead>
                <tr>
                  <th className="col-nome">Funcionário</th>
                  {cobertura.map((c) => (
                    <th key={c.hora} className={c.falta > 0 ? 'falta' : ''}>
                      {horaCurta(c.hora)}
                    </th>
                  ))}
                  <th className="col-total">Horas</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map(({ f, indisps, escaladas, indispHoras }) => (
                  <tr key={f.id}>
                    <td className="col-nome">
                      <strong>{f.nome}</strong>
                      <div className="sub">
                        {f.cargo}
                        {indisps.map((i) => (
                          <span key={i.id} className="mini-indisp" title={i.motivo}>
                            {i.diaInteiro ? 'Indisponível' : `Indisp. ${i.horaInicio}–${i.horaFim}`}
                            {i.motivo ? ` · ${i.motivo}` : ''}
                          </span>
                        ))}
                      </div>
                    </td>
                    {horas.map((h) => {
                      const esc = escaladas.has(h)
                      const ind = indispHoras.has(h)
                      const previa = noArraste(f.id, h)
                      let cls = esc && ind ? 'conflito' : esc ? 'escalado' : ind ? 'indisp' : 'livre'
                      if (previa) cls += arraste!.modo === 'adicionar' ? (ind ? '' : ' previa-add') : ' previa-rem'
                      return (
                        <td
                          key={h}
                          className={`celula ${cls}`}
                          title={
                            somenteLeitura
                              ? esc && ind
                                ? 'Escalado, mas indisponível neste horário'
                                : esc
                                  ? 'Escalado'
                                  : ind
                                    ? 'Indisponível'
                                    : 'Não escalado'
                              : esc && ind
                              ? 'Escalado, mas indisponível neste horário'
                              : ind
                                ? 'Indisponível'
                                : esc
                                  ? 'Escalado — clique para remover'
                                  : 'Disponível — clique para escalar'
                          }
                          onMouseDown={(e) => {
                            e.preventDefault()
                            if (somenteLeitura || (ind && !esc)) return
                            setArraste({ funcionarioId: f.id, modo: esc ? 'remover' : 'adicionar', inicio: h, atual: h })
                          }}
                          onMouseEnter={() => arraste?.funcionarioId === f.id && setArraste({ ...arraste, atual: h })}
                        >
                          {esc && ind ? '!' : ''}
                        </td>
                      )
                    })}
                    <td className="col-total">{escaladas.size ? `${escaladas.size}h` : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="linha-suave">
                  <td className="col-nome">Mínimo</td>
                  {cobertura.map((c) => (
                    <td key={c.hora} className="contagem">
                      {c.minimo}
                    </td>
                  ))}
                  <td className="col-total" />
                </tr>
                <tr>
                  <td className="col-nome">Escalados</td>
                  {cobertura.map((c) => (
                    <td key={c.hora} className={`contagem ${c.falta > 0 ? 'falta' : 'ok'}`}>
                      {c.escalados}
                    </td>
                  ))}
                  <td className="col-total" />
                </tr>
                <tr className="linha-suave">
                  <td className="col-nome">Disponíveis</td>
                  {cobertura.map((c) => (
                    <td key={c.hora} className={`contagem ${c.disponiveis < c.minimo ? 'falta-forte' : ''}`}>
                      {c.disponiveis}
                    </td>
                  ))}
                  <td className="col-total" />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="legenda">
            <span><i className="celula escalado" /> Escalado</span>
            <span><i className="celula livre" /> Disponível</span>
            <span><i className="celula indisp" /> Indisponível</span>
            <span><i className="celula conflito" /> Escalado em horário indisponível</span>
            <span><i className="leg-falta" /> Hora abaixo do mínimo</span>
          </div>
        </>
      )}

      <Modal titulo="Escalar turno" aberto={modal === 'turno'} onFechar={() => setModal(null)}>
        <TurnoForm escala={escala} data={data} onSalvo={() => setModal(null)} />
      </Modal>
      <Modal titulo="Lançar indisponibilidade" aberto={modal === 'indisp'} onFechar={() => setModal(null)}>
        <IndisponibilidadeForm
          escala={escala}
          indisp={null}
          dataInicial={data}
          onSalvo={async () => {
            await recarregar()
            setModal(null)
          }}
        />
      </Modal>
      <Modal titulo="Horários e mínimo de pessoal" aberto={modal === 'config'} onFechar={() => setModal(null)}>
        <ConfigEscalaForm escala={escala} onSalvo={() => setModal(null)} />
      </Modal>
      <Modal titulo="Copiar escala de outro dia" aberto={modal === 'copiar'} onFechar={() => setModal(null)}>
        <CopiarForm escala={escala} data={data} onSalvo={() => setModal(null)} />
      </Modal>
    </section>
  )
}

function TurnoForm({ escala, data, onSalvo }: { escala: DadosEscala; data: string; onSalvo: () => void }) {
  const horas = horasDoDia(escala.config)
  const [funcionarioId, setFuncionarioId] = useState('')
  const [inicio, setInicio] = useState(horas[0])
  const [fim, setFim] = useState(Math.min(horas[0] + 8, escala.config.fechamento))
  const [erro, setErro] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!funcionarioId) return setErro('Selecione o funcionário.')
    if (fim <= inicio) return setErro('O fim do turno deve ser depois do início.')
    const indisps = indisponibilidadesNoDia(escala.indisponibilidades, funcionarioId, data)
    const atuais = horasEscaladas(escala.turnos, funcionarioId, data)
    const bloqueadas: number[] = []
    for (let h = inicio; h < fim; h++) {
      if (indisps.some((i) => cobreHora(i, h))) bloqueadas.push(h)
      else atuais.add(h)
    }
    if (bloqueadas.length === fim - inicio) return setErro('O funcionário está indisponível em todo esse horário.')
    await repo.definirTurnosDoDia(funcionarioId, data, horasParaIntervalos(atuais))
    await escala.recarregar()
    if (bloqueadas.length) alert(`Horas não escaladas por indisponibilidade: ${bloqueadas.map(horaCurta).join(', ')}`)
    onSalvo()
  }

  const opcoesFim = [...horas.slice(1), escala.config.fechamento]
  return (
    <form className="form" onSubmit={salvar}>
      <p className="sub">{formatarData(data)}</p>
      <label>
        Funcionário
        <select value={funcionarioId} onChange={(e) => setFuncionarioId(e.target.value)}>
          <option value="" disabled>
            Selecione
          </option>
          {escala.funcionarios
            .filter((f) => f.ativo)
            .map((f) => {
              const ind = indisponibilidadesNoDia(escala.indisponibilidades, f.id, data)
              const diaTodo = ind.some((i) => i.diaInteiro)
              return (
                <option key={f.id} value={f.id} disabled={diaTodo}>
                  {f.nome}
                  {diaTodo ? ' (indisponível o dia todo)' : ind.length ? ' (indisponível em parte do dia)' : ''}
                </option>
              )
            })}
        </select>
      </label>
      <div className="grade-2">
        <label>
          Início
          <select value={inicio} onChange={(e) => setInicio(Number(e.target.value))}>
            {horas.map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>
        </label>
        <label>
          Fim
          <select value={fim} onChange={(e) => setFim(Number(e.target.value))}>
            {opcoesFim.map((h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, '0')}:00
              </option>
            ))}
          </select>
        </label>
      </div>
      {erro && <p className="erro">{erro}</p>}
      <footer className="form-rodape">
        <button type="submit" className="btn primario">
          Escalar
        </button>
      </footer>
    </form>
  )
}

function CopiarForm({ escala, data, onSalvo }: { escala: DadosEscala; data: string; onSalvo: () => void }) {
  const [origem, setOrigem] = useState(deslocarDia(data, -7))

  async function copiar(e: FormEvent) {
    e.preventDefault()
    const pulados: string[] = []
    for (const f of escala.funcionarios.filter((f) => f.ativo)) {
      const indisps = indisponibilidadesNoDia(escala.indisponibilidades, f.id, data)
      const horas = [...horasEscaladas(escala.turnos, f.id, origem)]
      const permitidas = horas.filter((h) => !indisps.some((i) => cobreHora(i, h)))
      if (permitidas.length < horas.length) pulados.push(f.nome)
      await repo.definirTurnosDoDia(f.id, data, horasParaIntervalos(permitidas))
    }
    await escala.recarregar()
    if (pulados.length) alert(`Algumas horas não foram copiadas por indisponibilidade: ${pulados.join(', ')}`)
    onSalvo()
  }

  return (
    <form className="form" onSubmit={copiar}>
      <p className="sub">
        A escala de {nomeDiaSemana(data).toLowerCase()}, {formatarData(data)} será substituída pela do dia escolhido.
      </p>
      <div className="chips">
        <button type="button" className={`chip ${origem === deslocarDia(data, -1) ? 'ativo' : ''}`} onClick={() => setOrigem(deslocarDia(data, -1))}>
          Dia anterior
        </button>
        <button type="button" className={`chip ${origem === deslocarDia(data, -7) ? 'ativo' : ''}`} onClick={() => setOrigem(deslocarDia(data, -7))}>
          Mesmo dia da semana passada
        </button>
      </div>
      <label>
        Copiar de
        <input type="date" value={origem} onChange={(e) => setOrigem(e.target.value)} />
      </label>
      <footer className="form-rodape">
        <button type="submit" className="btn primario">
          Copiar escala
        </button>
      </footer>
    </form>
  )
}

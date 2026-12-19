import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { FiltroEscala } from '../../data/useOcultos'
import { FiltroFuncionarios } from '../../components/FiltroFuncionarios'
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
  horarioDoDia,
  horasParaIntervalos,
  inicioDaSemana,
  indisponibilidadesNoDia,
  nomeDiaSemana,
  textoHorario,
} from '../../utils/escala'
import { IndisponibilidadeForm } from './IndisponibilidadesPage'
import { useFilaEscala } from '../../data/useFilaEscala'

interface Props {
  escala: DadosEscala
  data: string
  setData: (d: string) => void
  /** Usuário comum: apenas visualiza a escala */
  somenteLeitura?: boolean
  /** Abre a página de horário de funcionamento */
  abrirFuncionamento?: () => void
  /** Administração: funcionários ocultos (comum à Escala mensal) */
  filtro?: FiltroEscala
}

interface Arraste {
  funcionarioId: string
  modo: 'adicionar' | 'remover'
  inicio: number
  atual: number
}

export function EscalaDiaPage({ escala, data, setData, somenteLeitura = false, abrirFuncionamento, filtro }: Props) {
  const { funcionarios, turnos, indisponibilidades, config, recarregar } = escala
  const [arraste, setArraste] = useState<Arraste | null>(null)
  const [modal, setModal] = useState<'turno' | 'indisp' | 'copiar' | null>(null)
  const hoje = hojeISO()

  const ativos = useMemo(() => funcionarios.filter((f) => f.ativo), [funcionarios])
  const horario = horarioDoDia(config, data)
  // Liberação da semana para os usuários sem senha
  const segunda = inicioDaSemana(data)
  const semanaLiberada = escala.semanasLiberadas.has(segunda)
  const periodoSemana = `${formatarData(segunda).slice(0, 5)} a ${formatarData(deslocarDia(segunda, 6)).slice(0, 5)}`

  async function alternarLiberacao() {
    if (semanaLiberada && !confirm(`Bloquear a semana de ${periodoSemana}? Os usuários sem senha deixam de ver a escala dela.`)) return
    try {
      await repo.definirSemanaLiberada(segunda, !semanaLiberada)
    } finally {
      await recarregar()
    }
  }
  const horas = useMemo(() => horasDoDia(config, data), [config, data])

  // Cliques rápidos: a tela muda na hora e as gravações vão para o banco uma de cada vez
  const fila = useFilaEscala(recarregar)
  const { horasNaTela } = fila

  const linhas = useMemo(
    () =>
      ativos.filter((f) => !filtro?.ocultos.has(f.id)).map((f) => {
        const indisps = indisponibilidadesNoDia(indisponibilidades, f.id, data)
        const escaladas = horasNaTela(f.id, data, horasEscaladas(turnos, f.id, data))
        const indispHoras = new Set(horas.filter((h) => indisps.some((i) => cobreHora(i, h))))
        return { f, indisps, escaladas, indispHoras }
      }),
    [ativos, indisponibilidades, turnos, data, horas, horasNaTela, filtro?.ocultos],
  )

  const cobertura = useMemo(
    () => coberturaDoDia(data, funcionarios, turnos, indisponibilidades, config),
    [data, funcionarios, turnos, indisponibilidades, config],
  )

  // Envia só as horas adicionadas/removidas; o banco aplica sobre o que está salvo agora
  const { alterar } = fila
  const alterarHoras = useCallback(
    (funcionarioId: string, atuais: Set<number>, mudanca: { adicionar?: number[]; remover?: number[] }) =>
      alterar(funcionarioId, data, atuais, mudanca),
    [alterar, data],
  )

  // Finaliza o arraste ao soltar o mouse em qualquer lugar
  useEffect(() => {
    if (!arraste) return
    const soltar = () => {
      const linha = linhas.find((l) => l.f.id === arraste.funcionarioId)
      setArraste(null)
      if (!linha) return
      const [a, b] = [Math.min(arraste.inicio, arraste.atual), Math.max(arraste.inicio, arraste.atual)]
      const faixa: number[] = []
      for (let h = a; h <= b; h++) if (arraste.modo === 'remover' || !linha.indispHoras.has(h)) faixa.push(h)
      if (!faixa.length) return
      alterarHoras(arraste.funcionarioId, linha.escaladas, arraste.modo === 'adicionar' ? { adicionar: faixa } : { remover: faixa })
    }
    window.addEventListener('mouseup', soltar)
    return () => window.removeEventListener('mouseup', soltar)
  }, [arraste, linhas, alterarHoras])

  const noArraste = (fid: string, h: number) =>
    arraste?.funcionarioId === fid && h >= Math.min(arraste.inicio, arraste.atual) && h <= Math.max(arraste.inicio, arraste.atual)

  async function limparDia() {
    if (!confirm(`Apagar toda a escala de ${formatarData(data)}?`)) return
    try {
      // Todos os funcionários, inclusive quem foi escalado em outra aba ou aparelho
      for (const f of funcionarios) await repo.definirTurnosDoDia(f.id, data, [])
    } finally {
      await recarregar()
    }
  }

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Escala diária</h1>
          <p className="sub">
            {somenteLeitura
              ? 'Visualização da escala. Para alterar, acesse a Administração.'
              : 'Clique ou arraste nas horas para escalar. Arraste sobre horas já escaladas para remover.'}
          </p>
        </div>
        {!somenteLeitura && (
        <div className="botoes">
          <button className="btn" onClick={abrirFuncionamento}>
            ⚙ Funcionamento
          </button>
          <button className="btn" onClick={() => setModal('indisp')} disabled={!ativos.length}>
            + Indisponibilidade
          </button>
          <button className="btn primario" onClick={() => setModal('turno')} disabled={!ativos.length || !horario.aberto || fila.salvando}>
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
        <span className={`info-horario ${horario.especial ? 'especial' : ''}`} title="Horário de funcionamento do dia">
          🕒 {textoHorario(horario)}
          {horario.especial && ` · ${horario.especial.descricao}`}
        </span>
        {!somenteLeitura && (
          <button
            className={`chip-liberacao ${semanaLiberada ? 'liberada' : ''}`}
            onClick={alternarLiberacao}
            title={semanaLiberada ? 'Clique para bloquear a semana' : 'Clique para liberar a semana aos usuários sem senha'}
          >
            {semanaLiberada ? `👁 Semana ${periodoSemana} liberada` : `🔒 Semana ${periodoSemana} não liberada · Liberar`}
          </button>
        )}
        {data !== hoje && (
          <button className="btn link" onClick={() => setData(hoje)}>
            Hoje
          </button>
        )}
        <span className="espaco" />
        {filtro && <FiltroFuncionarios funcionarios={funcionarios} filtro={filtro} />}
        {!somenteLeitura && (
          <>
            <button className="btn pequeno" onClick={() => setModal('copiar')} disabled={!ativos.length || !horario.aberto || fila.salvando}>
              Copiar de outro dia
            </button>
            <button className="btn pequeno perigo" onClick={limparDia} disabled={!linhas.some((l) => l.escaladas.size) || fila.salvando}>
              Limpar dia
            </button>
          </>
        )}
      </div>

      {ativos.length === 0 ? (
        <div className="vazio">
          {somenteLeitura ? 'Nenhum funcionário cadastrado.' : 'Cadastre funcionários no menu Escala → Funcionários para montar a escala.'}
        </div>
      ) : somenteLeitura && !semanaLiberada ? (
        <div className="vazio">🔒 A escala da semana de {periodoSemana} ainda não foi liberada.</div>
      ) : !horario.aberto ? (
        <div className="vazio">
          A padaria fica fechada neste dia{horario.especial ? ` (${horario.especial.descricao})` : ''}.
        </div>
      ) : (
        <>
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
      <Modal titulo="Copiar escala de outro dia" aberto={modal === 'copiar'} onFechar={() => setModal(null)}>
        <CopiarForm escala={escala} data={data} onSalvo={() => setModal(null)} />
      </Modal>
    </section>
  )
}

function TurnoForm({ escala, data, onSalvo }: { escala: DadosEscala; data: string; onSalvo: () => void }) {
  const horas = horasDoDia(escala.config, data)
  const { fechamento } = horarioDoDia(escala.config, data)
  const [funcionarioId, setFuncionarioId] = useState('')
  const [inicio, setInicio] = useState(horas[0])
  const [fim, setFim] = useState(Math.min(horas[0] + 8, fechamento))
  const [erro, setErro] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!funcionarioId) return setErro('Selecione o funcionário.')
    if (fim <= inicio) return setErro('O fim do turno deve ser depois do início.')
    const indisps = indisponibilidadesNoDia(escala.indisponibilidades, funcionarioId, data)
    const adicionar: number[] = []
    const bloqueadas: number[] = []
    for (let h = inicio; h < fim; h++) {
      if (indisps.some((i) => cobreHora(i, h))) bloqueadas.push(h)
      else adicionar.push(h)
    }
    if (!adicionar.length) return setErro('O funcionário está indisponível em todo esse horário.')
    try {
      await repo.alterarHorasDoDia(funcionarioId, data, { adicionar })
    } finally {
      await escala.recarregar()
    }
    if (bloqueadas.length) alert(`Horas não escaladas por indisponibilidade: ${bloqueadas.map(horaCurta).join(', ')}`)
    onSalvo()
  }

  const opcoesFim = [...horas.slice(1), fechamento]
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
    // Lê do banco como o dia de origem está agora
    const turnosAtuais = (await repo.listarTurnos()).filter((t) => t.data === origem)
    for (const f of escala.funcionarios.filter((f) => f.ativo)) {
      const indisps = indisponibilidadesNoDia(escala.indisponibilidades, f.id, data)
      const horas = [...horasEscaladas(turnosAtuais, f.id, origem)]
      const abertas = new Set(horasDoDia(escala.config, data))
      const permitidas = horas.filter((h) => abertas.has(h) && !indisps.some((i) => cobreHora(i, h)))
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

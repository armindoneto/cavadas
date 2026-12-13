import { useMemo, useState } from 'react'
import type { DadosEscala } from '../../data/useEscala'
import type { Funcionario, Indisponibilidade } from '../../types'
import { AvisoIndisp } from '../../components/AvisoIndisp'
import { deslocarMes, formatarData, hojeISO, mesAtual, nomeDoMes, parseData } from '../../utils/format'
import {
  deslocarDia,
  horasEscaladas,
  horasParaIntervalos,
  indisponibilidadesNoDia,
  inicioDaSemana,
  nomeDiaSemana,
} from '../../utils/escala'

interface Props {
  escala: DadosEscala
  abrirDia: (data: string) => void
}

interface DiaFuncionario {
  intervalos: { horaInicio: string; horaFim: string }[]
  horas: number
  indisps: Indisponibilidade[]
}

function diasDoMes(mes: string): string[] {
  const [a, m] = mes.split('-').map(Number)
  const total = new Date(a, m, 0).getDate()
  return Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)
}

const fimDeSemana = (d: string) => [0, 6].includes(parseData(d).getDay())
const hh = (hm: string) => hm.slice(0, 2)

/** Monta, para um funcionário, o que acontece em cada dia do mês. */
function montarDias(escala: DadosEscala, f: Funcionario, dias: string[]): Map<string, DiaFuncionario> {
  const m = new Map<string, DiaFuncionario>()
  for (const d of dias) {
    const horas = horasEscaladas(escala.turnos, f.id, d)
    m.set(d, {
      intervalos: horasParaIntervalos(horas),
      horas: horas.size,
      indisps: indisponibilidadesNoDia(escala.indisponibilidades, f.id, d),
    })
  }
  return m
}

export function EscalaMensalPage({ escala, abrirDia }: Props) {
  const [mes, setMes] = useState(mesAtual())
  const [filtro, setFiltro] = useState('')
  const dias = useMemo(() => diasDoMes(mes), [mes])

  const linhas = useMemo(
    () =>
      escala.funcionarios
        .map((f) => {
          const porDia = montarDias(escala, f, dias)
          const total = [...porDia.values()].reduce((s, d) => s + d.horas, 0)
          return { f, porDia, total }
        })
        .filter((l) => l.f.ativo || l.total > 0),
    [escala, dias],
  )
  const selecionado = linhas.find((l) => l.f.id === filtro)

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Escala mensal</h1>
          <p className="sub">Clique em um dia para abrir a escala daquele dia.</p>
        </div>
      </header>

      <div className="seletor-mes">
        <button className="btn" onClick={() => setMes(deslocarMes(mes, -1))} aria-label="Mês anterior">
          ‹
        </button>
        <strong>{nomeDoMes(mes)}</strong>
        <button className="btn" onClick={() => setMes(deslocarMes(mes, 1))} aria-label="Próximo mês">
          ›
        </button>
        {mes !== mesAtual() && (
          <button className="btn link" onClick={() => setMes(mesAtual())}>
            Mês atual
          </button>
        )}
        <span className="espaco" />
        <select className="filtro-func" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="">Todos os funcionários</option>
          {linhas.map((l) => (
            <option key={l.f.id} value={l.f.id}>
              {l.f.nome}
            </option>
          ))}
        </select>
      </div>

      {linhas.length === 0 ? (
        <div className="vazio">Nenhum funcionário cadastrado.</div>
      ) : selecionado ? (
        <CalendarioFuncionario mes={mes} dias={dias} linha={selecionado} abrirDia={abrirDia} />
      ) : (
        <PlanilhaGeral dias={dias} linhas={linhas} abrirDia={abrirDia} verFuncionario={setFiltro} />
      )}
    </section>
  )
}

/* ---------- Visão geral: planilha funcionários × dias ---------- */

interface PlanilhaProps {
  dias: string[]
  linhas: { f: Funcionario; porDia: Map<string, DiaFuncionario>; total: number }[]
  abrirDia: (d: string) => void
  verFuncionario: (id: string) => void
}

function PlanilhaGeral({ dias, linhas, abrirDia, verFuncionario }: PlanilhaProps) {
  const hoje = hojeISO()
  return (
    <div className="grade-escala-wrap">
      <table className="planilha-mes">
        <thead>
          <tr>
            <th className="col-nome">Funcionário</th>
            {dias.map((d) => (
              <th
                key={d}
                className={`${fimDeSemana(d) ? 'fds' : ''} ${d === hoje ? 'hoje' : ''}`}
                onClick={() => abrirDia(d)}
                title={`${nomeDiaSemana(d)}, ${formatarData(d)}`}
              >
                <span>{nomeDiaSemana(d, 'short')}</span>
                {d.slice(8)}
              </th>
            ))}
            <th className="col-total">Total</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map(({ f, porDia, total }) => (
            <tr key={f.id}>
              <td className="col-nome clicavel" onClick={() => verFuncionario(f.id)} title="Ver calendário do funcionário">
                <strong>{f.nome}</strong>
                {f.cargo && <div className="sub">{f.cargo}</div>}
              </td>
              {dias.map((d) => {
                const dia = porDia.get(d)!
                const indispTotal = dia.indisps.some((i) => i.diaInteiro)
                // Indisponibilidades que a célula não mostra sozinha: as parciais, ou qualquer uma em dia com turno
                const avisos = dia.indisps.filter((i) => !i.diaInteiro || dia.horas > 0)
                return (
                  <td
                    key={d}
                    className={`${dia.horas ? 'trab' : ''} ${!dia.horas && indispTotal ? 'indisp-dia' : ''} ${fimDeSemana(d) ? 'fds' : ''} ${avisos.length ? 'com-aviso' : ''}`}
                    onClick={() => abrirDia(d)}
                    title={
                      dia.horas
                        ? dia.intervalos.map((i) => `${i.horaInicio}–${i.horaFim}`).join(', ')
                        : dia.indisps.map((i) => i.motivo || 'Indisponível').join(', ')
                    }
                  >
                    {dia.intervalos.map((i) => (
                      <div key={i.horaInicio}>
                        {hh(i.horaInicio)}–{hh(i.horaFim)}
                      </div>
                    ))}
                    {!dia.horas && indispTotal && <small>{dia.indisps.find((i) => i.diaInteiro)?.motivo || 'Indisp.'}</small>}
                    {avisos.length > 0 && <AvisoIndisp indisps={avisos} />}
                  </td>
                )
              })}
              <td className="col-total">
                <strong>{total}h</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- Visão individual: calendário ---------- */

interface CalendarioProps {
  mes: string
  dias: string[]
  linha: { f: Funcionario; porDia: Map<string, DiaFuncionario>; total: number }
  abrirDia: (d: string) => void
}

const SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

function CalendarioFuncionario({ mes, dias, linha, abrirDia }: CalendarioProps) {
  const hoje = hojeISO()
  // Semanas completas (segunda a domingo) que cobrem o mês
  const semanas: string[][] = []
  for (let d = inicioDaSemana(dias[0]); d <= dias[dias.length - 1]; d = deslocarDia(d, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => deslocarDia(d, i)))
  }
  const diasTrab = [...linha.porDia.values()].filter((d) => d.horas).length

  return (
    <>
      <div className="calendario-topo">
        <h2>
          {linha.f.nome}
          {linha.f.cargo && <span className="sub"> · {linha.f.cargo}</span>}
        </h2>
        <span className="sub">
          {diasTrab} dia(s) · {linha.total}h no mês
        </span>
      </div>
      <div className="calendario">
        {SEMANA.map((s) => (
          <div key={s} className="cal-cab">
            {s}
          </div>
        ))}
        {semanas.flat().map((d) => {
          const doMes = d.startsWith(mes)
          const dia = doMes ? linha.porDia.get(d) : undefined
          const indispTotal = dia?.indisps.some((i) => i.diaInteiro)
          return (
            <button
              key={d}
              className={`cal-dia ${!doMes ? 'fora' : ''} ${dia?.horas ? 'trab' : ''} ${indispTotal && !dia?.horas ? 'indisp-dia' : ''} ${d === hoje ? 'hoje' : ''}`}
              onClick={() => doMes && abrirDia(d)}
              disabled={!doMes}
            >
              <span className="cal-num">{Number(d.slice(8))}</span>
              {dia?.intervalos.map((i) => (
                <span key={i.horaInicio} className="cal-turno">
                  {i.horaInicio} – {i.horaFim}
                </span>
              ))}
              {dia && dia.horas > 0 && <span className="cal-horas">{dia.horas}h</span>}
              {dia?.indisps.map((i) => (
                <span key={i.id} className={`cal-indisp ${i.diaInteiro ? 'total' : ''}`}>
                  {i.diaInteiro ? i.motivo || 'Indisponível' : `Indisp. ${i.horaInicio}–${i.horaFim}`}
                </span>
              ))}
            </button>
          )
        })}
      </div>
    </>
  )
}

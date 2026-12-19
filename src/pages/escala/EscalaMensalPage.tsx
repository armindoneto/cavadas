import { Fragment, useEffect, useMemo, useState } from 'react'
import type { FiltroEscala } from '../../data/useOcultos'
import { FiltroFuncionarios } from '../../components/FiltroFuncionarios'
import type { DadosEscala } from '../../data/useEscala'
import type { Funcionario, Indisponibilidade } from '../../types'
import { AvisoIndisp } from '../../components/AvisoIndisp'
import { repo } from '../../data'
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
  /** Administração: libera semanas; sem senha: semanas não liberadas ficam bloqueadas */
  admin: boolean
  /** Administração: funcionários ocultos (comum à Escala diária) */
  filtro?: FiltroEscala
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

/** Dias de `de` até `ate` (inclusive), no máximo `limite` dias */
function diasEntre(de: string, ate: string, limite = 93): string[] {
  const dias: string[] = []
  for (let d = de; d <= ate && dias.length < limite; d = deslocarDia(d, 1)) dias.push(d)
  return dias
}

/** Agrupa os dias por semana (segunda a domingo) */
function semanasDe(dias: string[]): string[][] {
  const grupos: string[][] = []
  for (const d of dias) {
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && inicioDaSemana(ultimo[0]) === inicioDaSemana(d)) ultimo.push(d)
    else grupos.push([d])
  }
  return grupos
}

const fmtCurto = (d: string) => parseData(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
const ultimoDiaDoMes = (mes: string) => diasDoMes(mes).slice(-1)[0]
const CHAVE_POR_SEMANA = 'cavadas:escala-por-semana'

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

export function EscalaMensalPage({ escala, abrirDia, admin, filtro: filtroOcultos }: Props) {
  const [mes, setMes] = useState(mesAtual())
  const [filtro, setFiltro] = useState('')
  // Mês inteiro ou um período escolhido (De / Até)
  const [modo, setModo] = useState<'mes' | 'periodo'>('mes')
  const [de, setDe] = useState(`${mesAtual()}-01`)
  const [ate, setAte] = useState(ultimoDiaDoMes(mesAtual()))
  // Total por semana (a escolha fica salva neste aparelho)
  const [porSemana, setPorSemana] = useState(() => localStorage.getItem(CHAVE_POR_SEMANA) === '1')
  useEffect(() => localStorage.setItem(CHAVE_POR_SEMANA, porSemana ? '1' : '0'), [porSemana])

  const periodoValido = modo === 'mes' || (!!de && !!ate && de <= ate)
  const dias = useMemo(() => (modo === 'mes' ? diasDoMes(mes) : periodoValido ? diasEntre(de, ate) : []), [modo, mes, de, ate, periodoValido])
  const periodoCortado = modo === 'periodo' && periodoValido && dias[dias.length - 1] !== ate
  const rotuloTotal = modo === 'mes' ? 'no mês' : 'no período'

  function usarPeriodo(inicio: string, fim: string) {
    setModo('periodo')
    setDe(inicio)
    setAte(fim)
  }
  const segunda = inicioDaSemana(hojeISO())

  // Liberação das semanas para os usuários sem senha
  const liberadas = escala.semanasLiberadas
  const bloqueado = (d: string) => !admin && !liberadas.has(inicioDaSemana(d))
  const semanasDoPeriodo = semanasDe(dias).map((g) => inicioDaSemana(g[0]))
  const algumaBloqueada = !admin && dias.some(bloqueado)

  async function alternarSemana(inicio: string) {
    const liberada = liberadas.has(inicio)
    const rotulo = `${fmtCurto(inicio)} a ${fmtCurto(deslocarDia(inicio, 6))}`
    if (liberada && !confirm(`Bloquear a semana de ${rotulo}? Os usuários sem senha deixam de ver a escala dela.`)) return
    try {
      await repo.definirSemanaLiberada(inicio, !liberada)
    } finally {
      await escala.recarregar()
    }
  }

  const linhas = useMemo(
    () =>
      escala.funcionarios
        .map((f) => {
          const porDia = montarDias(escala, f, dias)
          const total = [...porDia.values()].reduce((s, d) => s + d.horas, 0)
          return { f, porDia, total }
        })
        .filter((l) => (l.f.ativo || l.total > 0) && !filtroOcultos?.ocultos.has(l.f.id)),
    [escala, dias, filtroOcultos?.ocultos],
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

      <div className="segmentado modo-escala">
        <button className={modo === 'mes' ? 'ativo' : ''} onClick={() => setModo('mes')}>
          Mês
        </button>
        <button
          className={modo === 'periodo' ? 'ativo' : ''}
          onClick={() => (modo === 'periodo' ? null : usarPeriodo(`${mes}-01`, ultimoDiaDoMes(mes)))}
        >
          Período
        </button>
      </div>

      <div className="seletor-mes">
        {modo === 'mes' ? (
          <>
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
          </>
        ) : (
          <div className="periodo">
            <label>
              De
              <input type="date" value={de} onChange={(e) => setDe(e.target.value)} />
            </label>
            <label>
              Até
              <input type="date" value={ate} min={de} onChange={(e) => setAte(e.target.value)} />
            </label>
            <div className="chips">
              <button className="chip" onClick={() => usarPeriodo(segunda, deslocarDia(segunda, 6))}>
                Esta semana
              </button>
              <button className="chip" onClick={() => usarPeriodo(deslocarDia(segunda, 7), deslocarDia(segunda, 13))}>
                Próxima semana
              </button>
              <button className="chip" onClick={() => usarPeriodo(hojeISO(), deslocarDia(hojeISO(), 14))}>
                Próximos 15 dias
              </button>
            </div>
          </div>
        )}
        <span className="espaco" />
        {admin && (
          <label className="check por-semana">
            <input type="checkbox" checked={porSemana} onChange={(e) => setPorSemana(e.target.checked)} />
            Total por semana
          </label>
        )}
        {filtroOcultos && <FiltroFuncionarios funcionarios={escala.funcionarios} filtro={filtroOcultos} />}
        <select className="filtro-func" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="">Todos os funcionários</option>
          {linhas.map((l) => (
            <option key={l.f.id} value={l.f.id}>
              {l.f.nome}
            </option>
          ))}
        </select>
      </div>

      {admin && dias.length > 0 && (
        <div className="faixa-liberacao">
          <span className="faixa-liberacao-rotulo">Liberadas para os usuários sem senha:</span>
          <div className="chips">
            {semanasDoPeriodo.map((inicio) => (
              <button
                key={inicio}
                className={`chip-liberacao ${liberadas.has(inicio) ? 'liberada' : ''}`}
                onClick={() => alternarSemana(inicio)}
                title={liberadas.has(inicio) ? 'Liberada · clique para bloquear' : 'Não liberada · clique para liberar'}
              >
                {liberadas.has(inicio) ? '👁' : '🔒'} {fmtCurto(inicio)}–{fmtCurto(deslocarDia(inicio, 6))}
              </button>
            ))}
          </div>
        </div>
      )}
      {algumaBloqueada && <p className="aviso-periodo bloqueio">🔒 Semanas em cinza ainda não foram liberadas pela Administração.</p>}

      {periodoCortado && (
        <p className="aviso-periodo">Mostrando os primeiros {dias.length} dias do período (até {formatarData(dias[dias.length - 1])}).</p>
      )}

      {linhas.length === 0 ? (
        <div className="vazio">Nenhum funcionário cadastrado.</div>
      ) : !periodoValido ? (
        <div className="vazio">Escolha um período válido: a data final deve ser igual ou depois da inicial.</div>
      ) : selecionado ? (
        <CalendarioFuncionario dias={dias} linha={selecionado} abrirDia={abrirDia} porSemana={admin && porSemana} totais={admin} rotuloTotal={rotuloTotal} bloqueado={bloqueado} />
      ) : (
        <PlanilhaGeral dias={dias} linhas={linhas} abrirDia={abrirDia} verFuncionario={setFiltro} porSemana={admin && porSemana} totais={admin} rotuloTotal={rotuloTotal} bloqueado={bloqueado} />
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
  porSemana: boolean
  /** Carga horária total (só na Administração) */
  totais: boolean
  rotuloTotal: string
  bloqueado: (d: string) => boolean
}

function PlanilhaGeral({ dias, linhas, abrirDia, verFuncionario, porSemana, totais, rotuloTotal, bloqueado }: PlanilhaProps) {
  const hoje = hojeISO()
  const semanas = semanasDe(dias)
  const horasNaSemana = (porDia: Map<string, DiaFuncionario>, semana: string[]) =>
    semana.reduce((s, d) => s + (porDia.get(d)?.horas ?? 0), 0)
  return (
    <div className="grade-escala-wrap">
      <table className="planilha-mes">
        <thead>
          <tr>
            <th className="col-nome">Funcionário</th>
            {semanas.map((semana) => (
              <Fragment key={semana[0]}>
                {semana.map((d) => (
                  <th
                    key={d}
                    className={`${fimDeSemana(d) ? 'fds' : ''} ${d === hoje ? 'hoje' : ''} ${bloqueado(d) ? 'bloqueada' : ''}`}
                    onClick={() => abrirDia(d)}
                    title={`${nomeDiaSemana(d)}, ${formatarData(d)}${bloqueado(d) ? ' · semana ainda não liberada' : ''}`}
                  >
                    <span>{nomeDiaSemana(d, 'short')}</span>
                    {d.slice(8)}
                  </th>
                ))}
                {porSemana && (
                  <th className="col-semana" title={`Semana de ${fmtCurto(semana[0])} a ${fmtCurto(semana[semana.length - 1])}`}>
                    <span>Semana</span>
                    {fmtCurto(semana[0])}
                    {semana.length > 1 && `–${fmtCurto(semana[semana.length - 1])}`}
                  </th>
                )}
              </Fragment>
            ))}
            {totais && (
              <th className="col-total">
                <span>Total</span>
                {rotuloTotal}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {linhas.map(({ f, porDia, total }) => (
            <tr key={f.id}>
              <td className="col-nome clicavel" onClick={() => verFuncionario(f.id)} title="Ver calendário do funcionário">
                <strong>{f.nome}</strong>
                {f.cargo && <div className="sub">{f.cargo}</div>}
              </td>
              {semanas.map((semana) => (
                <Fragment key={semana[0]}>
              {semana.map((d) => {
                if (bloqueado(d)) return <td key={d} className="bloqueada" title="Semana ainda não liberada" />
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
                  {porSemana && (
                    <td className="col-semana">
                      <strong>{bloqueado(semana[0]) ? '—' : `${horasNaSemana(porDia, semana)}h`}</strong>
                    </td>
                  )}
                </Fragment>
              ))}
              {totais && (
                <td className="col-total">
                  <strong>{total}h</strong>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- Visão individual: calendário ---------- */

interface CalendarioProps {
  dias: string[]
  linha: { f: Funcionario; porDia: Map<string, DiaFuncionario>; total: number }
  abrirDia: (d: string) => void
  porSemana: boolean
  /** Carga horária total (só na Administração) */
  totais: boolean
  rotuloTotal: string
  bloqueado: (d: string) => boolean
}

const SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

function CalendarioFuncionario({ dias, linha, abrirDia, porSemana, totais, rotuloTotal, bloqueado }: CalendarioProps) {
  const hoje = hojeISO()
  const noPeriodo = new Set(dias)
  // Semanas completas (segunda a domingo) que cobrem o período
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
          {diasTrab} dia(s)
          {totais && ` · ${linha.total}h ${rotuloTotal}`}
        </span>
      </div>
      <div className={`calendario ${porSemana ? 'com-semana' : ''}`}>
        {SEMANA.map((s) => (
          <div key={s} className="cal-cab">
            {s}
          </div>
        ))}
        {porSemana && <div className="cal-cab">Semana</div>}
        {semanas.map((semana) => (
          <Fragment key={semana[0]}>
        {semana.map((d) => {
          const doMes = noPeriodo.has(d)
          if (doMes && bloqueado(d))
            return (
              <div key={d} className="cal-dia bloqueado" title="Semana ainda não liberada">
                <span className="cal-num">{Number(d.slice(8))}</span>
                <span className="cal-cadeado">🔒</span>
              </div>
            )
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
            {porSemana && (
              <div className="cal-semana">
                <strong>
                  {bloqueado(semana[0])
                    ? '—'
                    : `${semana.filter((d) => noPeriodo.has(d)).reduce((s, d) => s + (linha.porDia.get(d)?.horas ?? 0), 0)}h`}
                </strong>
                <span>na semana</span>
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </>
  )
}

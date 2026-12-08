import { useMemo, useState } from 'react'
import type { DadosEscala } from '../../data/useEscala'
import { deslocarMes, formatarData, hojeISO, mesAtual, nomeDoMes, parseData } from '../../utils/format'
import {
  horasEscaladas,
  horasParaIntervalos,
  indisponibilidadesNoDia,
  nomeDiaSemana,
} from '../../utils/escala'

interface Props {
  escala: DadosEscala
  abrirDia: (data: string) => void
}

function diasDoMes(mes: string): string[] {
  const [a, m] = mes.split('-').map(Number)
  const total = new Date(a, m, 0).getDate()
  return Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)
}

const fimDeSemana = (d: string) => [0, 6].includes(parseData(d).getDay())
const fmtHoras = (h: number) => (Number.isInteger(h) ? `${h}h` : `${h.toFixed(1).replace('.', ',')}h`)

export function EscalaMensalPage({ escala, abrirDia }: Props) {
  const { funcionarios, turnos, indisponibilidades } = escala
  const [mes, setMes] = useState(mesAtual())
  const [filtro, setFiltro] = useState('')
  const hoje = hojeISO()
  const dias = useMemo(() => diasDoMes(mes), [mes])

  // Horas escaladas por funcionário e por dia no mês
  const resumo = useMemo(() => {
    const doMes = turnos.filter((t) => t.data.startsWith(mes))
    return funcionarios
      .map((f) => {
        const porDia = new Map<string, Set<number>>()
        for (const d of dias) {
          const h = horasEscaladas(doMes, f.id, d)
          if (h.size) porDia.set(d, h)
        }
        const totalHoras = [...porDia.values()].reduce((s, h) => s + h.size, 0)
        const diasIndisp = dias.filter((d) => indisponibilidadesNoDia(indisponibilidades, f.id, d).length).length
        return { f, porDia, totalHoras, diasTrabalhados: porDia.size, diasIndisp }
      })
      .filter((r) => r.f.ativo || r.totalHoras > 0)
  }, [funcionarios, turnos, indisponibilidades, mes, dias])

  const totalPorDia = useMemo(
    () => new Map(dias.map((d) => [d, resumo.reduce((s, r) => s + (r.porDia.get(d)?.size ?? 0), 0)])),
    [dias, resumo],
  )
  const totalGeral = resumo.reduce((s, r) => s + r.totalHoras, 0)
  const selecionado = resumo.find((r) => r.f.id === filtro)

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Escala mensal</h1>
          <p className="sub">Dias e horas escalados de cada funcionário no mês</p>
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
          {resumo.map((r) => (
            <option key={r.f.id} value={r.f.id}>
              {r.f.nome}
            </option>
          ))}
        </select>
      </div>

      {resumo.length === 0 ? (
        <div className="vazio">Nenhum funcionário cadastrado.</div>
      ) : selecionado ? (
        <DetalheFuncionario
          r={selecionado}
          dias={dias}
          escala={escala}
          hoje={hoje}
          abrirDia={abrirDia}
          voltar={() => setFiltro('')}
        />
      ) : (
        <>
          <table className="tabela">
            <thead>
              <tr>
                <th>Funcionário</th>
                <th className="num">Dias escalados</th>
                <th className="num">Horas no mês</th>
                <th className="num">Média por dia</th>
                <th className="num">Dias com indisponibilidade</th>
              </tr>
            </thead>
            <tbody>
              {resumo.map((r) => (
                <tr key={r.f.id} className="clicavel" onClick={() => setFiltro(r.f.id)} title="Ver detalhes">
                  <td>
                    <strong>{r.f.nome}</strong>
                    {r.f.cargo && <div className="sub">{r.f.cargo}</div>}
                  </td>
                  <td className="num">{r.diasTrabalhados}</td>
                  <td className="num">{fmtHoras(r.totalHoras)}</td>
                  <td className="num">{r.diasTrabalhados ? fmtHoras(r.totalHoras / r.diasTrabalhados) : '—'}</td>
                  <td className="num">{r.diasIndisp || '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>
                  <strong>Total</strong>
                </td>
                <td className="num" />
                <td className="num">
                  <strong>{fmtHoras(totalGeral)}</strong>
                </td>
                <td className="num" />
                <td className="num" />
              </tr>
            </tfoot>
          </table>

          <h2 className="titulo-secao">Horas por dia</h2>
          <div className="grade-escala-wrap">
            <table className="grade-mes">
              <thead>
                <tr>
                  <th className="col-nome">Funcionário</th>
                  {dias.map((d) => (
                    <th
                      key={d}
                      className={`${fimDeSemana(d) ? 'fds' : ''} ${d === hoje ? 'hoje' : ''}`}
                      onClick={() => abrirDia(d)}
                      title={`${nomeDiaSemana(d)}, ${formatarData(d)} — abrir escala do dia`}
                    >
                      <span>{nomeDiaSemana(d, 'short').slice(0, 1)}</span>
                      {Number(d.slice(8))}
                    </th>
                  ))}
                  <th className="col-total">Total</th>
                </tr>
              </thead>
              <tbody>
                {resumo.map((r) => (
                  <tr key={r.f.id}>
                    <td className="col-nome clicavel" onClick={() => setFiltro(r.f.id)}>
                      {r.f.nome}
                    </td>
                    {dias.map((d) => {
                      const h = r.porDia.get(d)?.size
                      const indisp = !h && indisponibilidadesNoDia(indisponibilidades, r.f.id, d).some((i) => i.diaInteiro)
                      return (
                        <td
                          key={d}
                          className={`${h ? 'trab' : ''} ${indisp ? 'indisp-dia' : ''} ${fimDeSemana(d) ? 'fds' : ''}`}
                          title={
                            h
                              ? `${formatarData(d)}: ${horasParaIntervalos(r.porDia.get(d)!)
                                  .map((i) => `${i.horaInicio}–${i.horaFim}`)
                                  .join(', ')}`
                              : indisp
                                ? 'Indisponível'
                                : ''
                          }
                        >
                          {h || ''}
                        </td>
                      )
                    })}
                    <td className="col-total">
                      <strong>{fmtHoras(r.totalHoras)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="col-nome">Total do dia</td>
                  {dias.map((d) => (
                    <td key={d} className={fimDeSemana(d) ? 'fds' : ''}>
                      {totalPorDia.get(d) || ''}
                    </td>
                  ))}
                  <td className="col-total">
                    <strong>{fmtHoras(totalGeral)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="legenda">
            <span><i className="leg-trab" /> Horas escaladas no dia</span>
            <span><i className="leg-indisp" /> Indisponível o dia inteiro</span>
            <span><i className="leg-fds" /> Fim de semana</span>
          </div>
        </>
      )}
    </section>
  )
}

interface DetalheProps {
  r: { f: DadosEscala['funcionarios'][number]; porDia: Map<string, Set<number>>; totalHoras: number; diasTrabalhados: number; diasIndisp: number }
  dias: string[]
  escala: DadosEscala
  hoje: string
  abrirDia: (d: string) => void
  voltar: () => void
}

function DetalheFuncionario({ r, dias, escala, hoje, abrirDia, voltar }: DetalheProps) {
  const [mostrarTodos, setMostrarTodos] = useState(false)
  const linhas = dias
    .map((d) => ({
      d,
      horas: r.porDia.get(d),
      indisps: indisponibilidadesNoDia(escala.indisponibilidades, r.f.id, d),
    }))
    .filter((l) => mostrarTodos || l.horas || l.indisps.length)

  return (
    <>
      <div className="detalhe-topo">
        <button className="btn pequeno" onClick={voltar}>
          ‹ Todos os funcionários
        </button>
        <h2>
          {r.f.nome}
          {r.f.cargo && <span className="sub"> · {r.f.cargo}</span>}
        </h2>
      </div>

      <div className="cartoes">
        <div className="cartao">
          <span className="cartao-rotulo">Dias escalados</span>
          <strong>{r.diasTrabalhados}</strong>
        </div>
        <div className="cartao">
          <span className="cartao-rotulo">Horas no mês</span>
          <strong>{fmtHoras(r.totalHoras)}</strong>
        </div>
        <div className="cartao">
          <span className="cartao-rotulo">Média por dia escalado</span>
          <strong>{r.diasTrabalhados ? fmtHoras(r.totalHoras / r.diasTrabalhados) : '—'}</strong>
        </div>
        <div className="cartao">
          <span className="cartao-rotulo">Dias com indisponibilidade</span>
          <strong>{r.diasIndisp}</strong>
        </div>
      </div>

      <label className="check" style={{ marginBottom: 12 }}>
        <input type="checkbox" checked={mostrarTodos} onChange={(e) => setMostrarTodos(e.target.checked)} />
        Mostrar todos os dias do mês
      </label>

      {linhas.length === 0 ? (
        <div className="vazio">Nenhum dia escalado neste mês.</div>
      ) : (
        <table className="tabela">
          <thead>
            <tr>
              <th>Data</th>
              <th>Horário</th>
              <th className="num">Horas</th>
              <th>Observações</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ d, horas, indisps }) => (
              <tr
                key={d}
                className={`clicavel ${!horas ? 'linha-folga' : ''} ${d === hoje ? 'linha-hoje' : ''}`}
                onClick={() => abrirDia(d)}
                title="Abrir escala do dia"
              >
                <td>
                  <strong>{formatarData(d)}</strong>
                  <div className="sub">{nomeDiaSemana(d)}</div>
                </td>
                <td>
                  {horas
                    ? horasParaIntervalos(horas)
                        .map((i) => `${i.horaInicio} – ${i.horaFim}`)
                        .join('  ·  ')
                    : <span className="sub">Não escalado</span>}
                </td>
                <td className="num">{horas ? fmtHoras(horas.size) : '—'}</td>
                <td>
                  {indisps.map((i) => (
                    <span key={i.id} className={`badge ${i.diaInteiro ? 'atrasada' : 'proxima'}`} style={{ marginRight: 4 }}>
                      {i.diaInteiro ? 'Indisponível' : `Indisp. ${i.horaInicio}–${i.horaFim}`}
                      {i.motivo ? ` · ${i.motivo}` : ''}
                    </span>
                  ))}
                  {!indisps.length && <span className="sub">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>
                <strong>Total</strong>
              </td>
              <td>{r.diasTrabalhados} dia(s)</td>
              <td className="num">
                <strong>{fmtHoras(r.totalHoras)}</strong>
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      )}
    </>
  )
}


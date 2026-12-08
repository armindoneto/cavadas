import { useMemo } from 'react'
import type { DadosEscala } from '../../data/useEscala'
import { formatarData, hojeISO, parseData } from '../../utils/format'
import { coberturaDoDia, deslocarDia, faixaGeral, horaCurta, horarioDoDia, inicioDaSemana, nomeDiaSemana } from '../../utils/escala'

interface Props {
  escala: DadosEscala
  data: string
  setData: (d: string) => void
  abrirDia: (d: string) => void
}

export function CoberturaSemanaPage({ escala, data, setData, abrirDia }: Props) {
  const { funcionarios, turnos, indisponibilidades, config } = escala
  const inicio = inicioDaSemana(data)
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => deslocarDia(inicio, i)), [inicio])
  // Linhas: todas as horas em que a padaria abre em algum dia da semana exibida
  const horas = useMemo(() => {
    const todas = faixaGeral(config)
    return todas.filter((h) => dias.some((d) => {
      const hd = horarioDoDia(config, d)
      return hd.aberto && h >= hd.abertura && h < hd.fechamento
    }))
  }, [config, dias])
  const hoje = hojeISO()

  const cobertura = useMemo(
    () => dias.map((d) => ({ data: d, horas: coberturaDoDia(d, funcionarios, turnos, indisponibilidades, config) })),
    [dias, funcionarios, turnos, indisponibilidades, config],
  )

  const totalFalta = cobertura.reduce((s, d) => s + d.horas.filter((h) => h.falta > 0).length, 0)
  const diasComFalta = cobertura.filter((d) => d.horas.some((h) => h.falta > 0)).length
  const fmtCurto = (d: string) => parseData(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Cobertura da semana</h1>
          <p className="sub">Funcionários escalados / mínimo exigido em cada hora. Clique em um dia para editar.</p>
        </div>
      </header>

      <div className="seletor-mes">
        <button className="btn" onClick={() => setData(deslocarDia(inicio, -7))} aria-label="Semana anterior">
          ‹
        </button>
        <strong>
          {formatarData(dias[0])} a {formatarData(dias[6])}
        </strong>
        <button className="btn" onClick={() => setData(deslocarDia(inicio, 7))} aria-label="Próxima semana">
          ›
        </button>
        {!dias.includes(hoje) && (
          <button className="btn link" onClick={() => setData(hoje)}>
            Semana atual
          </button>
        )}
      </div>

      <div className="cartoes unico">
        <div className={`cartao ${totalFalta ? 'atrasada' : 'paga'}`}>
          <span className="cartao-rotulo">Horas com falta na semana</span>
          <strong>{totalFalta || 'Nenhuma'}</strong>
          <span className="sub">em {diasComFalta} dia(s)</span>
        </div>
      </div>

      <div className="grade-escala-wrap">
        <table className="grade-semana">
          <thead>
            <tr>
              <th className="col-hora"></th>
              {cobertura.map((d) => {
                const faltas = d.horas.filter((h) => h.falta > 0).length
                const hd = horarioDoDia(config, d.data)
                return (
                  <th key={d.data} className={d.data === hoje ? 'hoje' : ''}>
                    <button className="cab-dia" onClick={() => abrirDia(d.data)}>
                      <span>{nomeDiaSemana(d.data, 'short')}</span>
                      <strong>{fmtCurto(d.data)}</strong>
                      {hd.especial && <span className="sub cab-especial">{hd.especial.descricao}</span>}
                      {hd.aberto ? (
                        <span className={`badge ${faltas ? 'atrasada' : 'paga'}`}>{faltas ? `${faltas}h com falta` : 'Completo'}</span>
                      ) : (
                        <span className="badge aberta">Fechado</span>
                      )}
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {horas.map((h) => (
              <tr key={h}>
                <td className="col-hora">{horaCurta(h)}</td>
                {cobertura.map((d) => {
                  const c = d.horas.find((x) => x.hora === h)
                  if (!c) return <td key={d.data} className="cob fechado" title="Fechado">–</td>
                  const cls = c.falta > 0 ? (c.disponiveis < c.minimo ? 'sem-gente' : 'falta') : c.escalados > c.minimo ? 'sobra' : 'ok'
                  return (
                    <td
                      key={d.data}
                      className={`cob ${cls}`}
                      onClick={() => abrirDia(d.data)}
                      title={`${c.escalados} escalado(s), ${c.disponiveis} disponível(is), mínimo ${c.minimo}`}
                    >
                      {c.escalados}
                      <small>/{c.minimo}</small>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="legenda">
        <span><i className="cob ok" /> No mínimo</span>
        <span><i className="cob sobra" /> Acima do mínimo</span>
        <span><i className="cob falta" /> Abaixo do mínimo</span>
        <span><i className="cob sem-gente" /> Abaixo do mínimo e sem disponíveis suficientes</span>
      </div>
    </section>
  )
}

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { DadosEscala } from '../../data/useEscala'
import type { ConfigEscala, HorarioDia, HorarioEspecial } from '../../types'
import { repo } from '../../data'
import { novoId } from '../../data/localRepository'
import { Modal } from '../../components/Modal'
import { formatarData, hojeISO } from '../../utils/format'
import { faixaGeral, horaCurta, horaTexto, minimoNaHora, nomeDiaSemana, textoHorario } from '../../utils/escala'
import { feriadosDoAno } from '../../utils/feriados'

const DIAS_SEMANA = [1, 2, 3, 4, 5, 6, 0]
const NOMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']
const HORAS_ABERTURA = Array.from({ length: 24 }, (_, h) => h)
const HORAS_FECHAMENTO = Array.from({ length: 24 }, (_, h) => h + 1)

export function FuncionamentoPage({ escala, voltar }: { escala: DadosEscala; voltar?: () => void }) {
  // Cada parte grava só o que mudou e depois recarrega o que está no banco
  const executar = async (acao: () => Promise<void>) => {
    try {
      await acao()
    } finally {
      await escala.recarregar()
    }
  }

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Horário de funcionamento</h1>
          <p className="sub">Define as horas que aparecem na escala e onde é cobrado o mínimo de funcionários.</p>
        </div>
        {voltar && (
          <button className="btn" onClick={voltar}>
            ‹ Voltar para a Escala diária
          </button>
        )}
      </header>
      <HorarioSemanal config={escala.config} executar={executar} />
      <DatasEspeciais config={escala.config} executar={executar} />
      <MinimoPorHora config={escala.config} executar={executar} />
    </section>
  )
}

type Executar = (acao: () => Promise<void>) => Promise<void>

/* ---------- Horário por dia da semana ---------- */

function HorarioSemanal({ config, executar }: { config: ConfigEscala; executar: Executar }) {
  // base = como os dias estavam quando a edição começou
  const [base, setBase] = useState(config.semana)
  const [semana, setSemana] = useState(config.semana)
  const [salvo, setSalvo] = useState(false)
  const diasAlterados = DIAS_SEMANA.filter((d) => JSON.stringify(semana[d]) !== JSON.stringify(base[d]))
  const alterado = diasAlterados.length > 0

  // Sem edição em andamento, acompanha o que vem do banco (ex.: alterado em outra aba)
  useEffect(() => {
    if (!alterado) {
      setBase(config.semana)
      setSemana(config.semana)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.semana])

  const set = (d: number, m: Partial<HorarioDia>) => {
    setSalvo(false)
    setSemana((s) => ({ ...s, [d]: { ...s[d], ...m } }))
  }

  async function enviar() {
    const invalido = DIAS_SEMANA.find((d) => semana[d].aberto && semana[d].fechamento <= semana[d].abertura)
    if (invalido !== undefined) return alert(`${NOMES[invalido]}: o fechamento deve ser depois da abertura.`)
    // Envia só os dias alterados aqui
    await executar(() => repo.atualizarHorarioSemana(Object.fromEntries(diasAlterados.map((d) => [d, semana[d]]))))
    setBase(semana)
    setSalvo(true)
  }

  return (
    <div className="painel">
      <div className="painel-topo">
        <h2>Horário normal da semana</h2>
        <div className="botoes">
          {salvo && !alterado && <span className="ok-salvo">✓ Salvo</span>}
          <button className="btn primario" onClick={enviar} disabled={!alterado}>
            Salvar horários
          </button>
        </div>
      </div>
      <table className="tabela tabela-semana">
        <tbody>
          {DIAS_SEMANA.map((d) => {
            const h = semana[d]
            return (
              <tr key={d} className={h.aberto ? '' : 'linha-inativa'}>
                <td>
                  <strong>{NOMES[d]}</strong>
                </td>
                <td>
                  <label className="check">
                    <input type="checkbox" checked={h.aberto} onChange={(e) => set(d, { aberto: e.target.checked })} />
                    Aberto
                  </label>
                </td>
                <td>
                  {h.aberto ? (
                    <div className="linha-inline horario">
                      <select value={h.abertura} onChange={(e) => set(d, { abertura: Number(e.target.value) })}>
                        {HORAS_ABERTURA.map((x) => (
                          <option key={x} value={x}>
                            {horaTexto(x)}
                          </option>
                        ))}
                      </select>
                      <span>às</span>
                      <select value={h.fechamento} onChange={(e) => set(d, { fechamento: Number(e.target.value) })}>
                        {HORAS_FECHAMENTO.map((x) => (
                          <option key={x} value={x}>
                            {horaTexto(x)}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <span className="sub">Fechado</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/* ---------- Datas especiais / feriados ---------- */

function DatasEspeciais({ config, executar }: { config: ConfigEscala; executar: Executar }) {
  const anoAtual = new Date().getFullYear()
  const [ano, setAno] = useState(anoAtual)
  const [editando, setEditando] = useState<HorarioEspecial | null>(null)
  const [modal, setModal] = useState<'form' | 'feriados' | null>(null)
  const hoje = hojeISO()

  const anos = useMemo(() => {
    const s = new Set([anoAtual, anoAtual + 1, ...config.especiais.map((e) => Number(e.data.slice(0, 4)))])
    return [...s].sort()
  }, [config.especiais, anoAtual])

  const lista = config.especiais.filter((e) => e.data.startsWith(String(ano))).sort((a, b) => a.data.localeCompare(b.data))

  async function remover(e: HorarioEspecial) {
    if (!confirm(`Remover "${e.descricao}" (${formatarData(e.data)})? O dia volta ao horário normal.`)) return
    await executar(() => repo.removerHorarioEspecial(e.id))
  }

  async function salvarEspecial(e: HorarioEspecial) {
    await executar(() => repo.salvarHorarioEspecial(e))
    setModal(null)
  }

  return (
    <div className="painel">
      <div className="painel-topo">
        <h2>Feriados e datas especiais</h2>
        <div className="botoes">
          <select value={ano} onChange={(e) => setAno(Number(e.target.value))} className="sel-ano">
            {anos.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <button className="btn" onClick={() => setModal('feriados')}>
            Adicionar feriados nacionais
          </button>
          <button
            className="btn primario"
            onClick={() => {
              setEditando(null)
              setModal('form')
            }}
          >
            + Data especial
          </button>
        </div>
      </div>
      <p className="sub" style={{ marginBottom: 10 }}>
        Nessas datas vale o horário definido aqui, no lugar do horário normal da semana.
      </p>

      {lista.length === 0 ? (
        <div className="vazio">Nenhuma data especial em {ano}.</div>
      ) : (
        <table className="tabela cartoes-celular">
          <thead>
            <tr>
              <th>Data</th>
              <th>Descrição</th>
              <th>Horário</th>
              <th className="acoes"></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((e) => (
              <tr key={e.id} className={e.data < hoje ? 'linha-inativa' : ''}>
                <td data-rotulo="Data">
                  <strong>{formatarData(e.data)}</strong>
                  <div className="sub">{nomeDiaSemana(e.data)}</div>
                </td>
                <td className="cartao-titulo">{e.descricao}</td>
                <td data-rotulo="Horário">
                  <span className={`badge ${e.aberto ? 'proxima' : 'atrasada'}`}>{textoHorario(e)}</span>
                </td>
                <td className="acoes">
                  <button
                    className="btn pequeno"
                    onClick={() => {
                      setEditando(e)
                      setModal('form')
                    }}
                  >
                    Editar
                  </button>
                  <button className="btn pequeno perigo" onClick={() => remover(e)}>
                    Remover
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Modal titulo={editando ? 'Editar data especial' : 'Nova data especial'} aberto={modal === 'form'} onFechar={() => setModal(null)}>
        <EspecialForm key={editando?.id ?? 'nova'} config={config} especial={editando} onSalvar={salvarEspecial} />
      </Modal>
      <Modal titulo="Adicionar feriados nacionais" aberto={modal === 'feriados'} onFechar={() => setModal(null)}>
        <ImportarFeriados
          key={ano}
          ano={ano}
          config={config}
          onSalvar={async (novos) => {
            await executar(() => repo.adicionarHorariosEspeciais(novos))
            setModal(null)
          }}
        />
      </Modal>
    </div>
  )
}

function CamposHorario({ h, set }: { h: HorarioDia; set: (m: Partial<HorarioDia>) => void }) {
  return (
    <>
      <div className="segmentado">
        <button type="button" className={!h.aberto ? 'ativo' : ''} onClick={() => set({ aberto: false })}>
          Fechado
        </button>
        <button type="button" className={h.aberto ? 'ativo' : ''} onClick={() => set({ aberto: true })}>
          Aberto em horário especial
        </button>
      </div>
      {h.aberto && (
        <div className="grade-2">
          <label>
            Abertura
            <select value={h.abertura} onChange={(e) => set({ abertura: Number(e.target.value) })}>
              {HORAS_ABERTURA.map((x) => (
                <option key={x} value={x}>
                  {horaTexto(x)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Fechamento
            <select value={h.fechamento} onChange={(e) => set({ fechamento: Number(e.target.value) })}>
              {HORAS_FECHAMENTO.map((x) => (
                <option key={x} value={x}>
                  {horaTexto(x)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </>
  )
}

function EspecialForm({
  config,
  especial,
  onSalvar,
}: {
  config: ConfigEscala
  especial: HorarioEspecial | null
  onSalvar: (e: HorarioEspecial) => void
}) {
  const [data, setData] = useState(especial?.data ?? hojeISO())
  const [descricao, setDescricao] = useState(especial?.descricao ?? '')
  const [h, setH] = useState<HorarioDia>(especial ?? { aberto: true, abertura: 7, fechamento: 13 })
  const [erro, setErro] = useState('')
  const existente = config.especiais.find((e) => e.data === data && e.id !== especial?.id)

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    if (!data) return setErro('Informe a data.')
    if (!descricao.trim()) return setErro('Informe uma descrição (ex.: Natal, Aniversário da cidade).')
    if (h.aberto && h.fechamento <= h.abertura) return setErro('O fechamento deve ser depois da abertura.')
    onSalvar({ id: especial?.id ?? novoId(), data, descricao: descricao.trim(), ...h })
  }

  return (
    <form className="form" onSubmit={enviar}>
      <div className="grade-2">
        <label>
          Data
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </label>
        <label>
          Descrição
          <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: Natal" autoFocus />
        </label>
      </div>
      <CamposHorario h={h} set={(m) => setH((x) => ({ ...x, ...m }))} />
      {existente && <p className="sub">⚠ Já existe "{existente.descricao}" nesta data; ela será substituída.</p>}
      {erro && <p className="erro">{erro}</p>}
      <footer className="form-rodape">
        <button type="submit" className="btn primario">
          Salvar
        </button>
      </footer>
    </form>
  )
}

function ImportarFeriados({
  ano,
  config,
  onSalvar,
}: {
  ano: number
  config: ConfigEscala
  onSalvar: (novos: HorarioEspecial[]) => void
}) {
  const sugeridos = useMemo(() => feriadosDoAno(ano), [ano])
  const jaExiste = (d: string) => config.especiais.some((e) => e.data === d)
  const [marcados, setMarcados] = useState(() => new Set(sugeridos.filter((f) => f.marcado && !jaExiste(f.data)).map((f) => f.data)))
  const [modo, setModo] = useState<'domingo' | 'fechado' | 'personalizado'>('domingo')
  const [h, setH] = useState<HorarioDia>({ aberto: true, abertura: 7, fechamento: 13 })
  const domingo = config.semana[0]

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    const horario: HorarioDia = modo === 'domingo' ? domingo : modo === 'fechado' ? { ...h, aberto: false } : h
    if (horario.aberto && horario.fechamento <= horario.abertura) return alert('O fechamento deve ser depois da abertura.')
    onSalvar(
      sugeridos
        .filter((f) => marcados.has(f.data))
        .map((f) => ({ id: novoId(), data: f.data, descricao: f.descricao, ...horario })),
    )
  }

  return (
    <form className="form" onSubmit={enviar}>
      <p className="sub">Selecione os feriados de {ano}. Depois, cada um pode ser editado individualmente.</p>
      <div className="lista-feriados">
        {sugeridos.map((f) => {
          const existe = jaExiste(f.data)
          return (
            <label key={f.data} className={`check ${existe ? 'linha-inativa' : ''}`}>
              <input
                type="checkbox"
                disabled={existe}
                checked={marcados.has(f.data)}
                onChange={(e) =>
                  setMarcados((s) => {
                    const n = new Set(s)
                    if (e.target.checked) n.add(f.data)
                    else n.delete(f.data)
                    return n
                  })
                }
              />
              <span className="data-feriado">{formatarData(f.data).slice(0, 5)}</span>
              {f.descricao}
              {existe && <span className="sub"> (já cadastrado)</span>}
            </label>
          )
        })}
      </div>
      <p className="rotulo-campo">Como a padaria funciona nesses dias?</p>
      <div className="segmentado">
        <button type="button" className={modo === 'domingo' ? 'ativo' : ''} onClick={() => setModo('domingo')}>
          Como domingo ({textoHorario(domingo)})
        </button>
        <button type="button" className={modo === 'fechado' ? 'ativo' : ''} onClick={() => setModo('fechado')}>
          Fechado
        </button>
        <button type="button" className={modo === 'personalizado' ? 'ativo' : ''} onClick={() => setModo('personalizado')}>
          Outro horário
        </button>
      </div>
      {modo === 'personalizado' && <CamposHorario h={{ ...h, aberto: true }} set={(m) => setH((x) => ({ ...x, ...m, aberto: true }))} />}
      <footer className="form-rodape">
        <button type="submit" className="btn primario" disabled={!marcados.size}>
          Adicionar {marcados.size} feriado(s)
        </button>
      </footer>
    </form>
  )
}

/* ---------- Mínimo de funcionários por hora ---------- */

const minimosDe = (config: ConfigEscala): Record<number, number> =>
  Object.fromEntries(Array.from({ length: 24 }, (_, h) => [h, minimoNaHora(config, h)]))

function MinimoPorHora({ config, executar }: { config: ConfigEscala; executar: Executar }) {
  const horas = faixaGeral(config)
  // base = como estavam quando a edição começou
  const [base, setBase] = useState(() => minimosDe(config))
  const [minimos, setMinimos] = useState(() => minimosDe(config))
  const horasAlteradas = Object.keys(minimos)
    .map(Number)
    .filter((h) => minimos[h] !== base[h])

  // Sem edição em andamento, acompanha o que vem do banco
  useEffect(() => {
    if (!horasAlteradas.length) {
      setBase(minimosDe(config))
      setMinimos(minimosDe(config))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.minimos, config.minimoPadrao])
  const [faixa, setFaixa] = useState({ de: horas[0] ?? 6, ate: (horas[horas.length - 1] ?? 20) + 1, valor: config.minimoPadrao })
  const [salvo, setSalvo] = useState(false)

  const definir = (h: number, v: number) => {
    setSalvo(false)
    setMinimos((m) => ({ ...m, [h]: Math.max(0, Math.min(50, v || 0)) }))
  }

  function aplicarFaixa() {
    setSalvo(false)
    setMinimos((m) => {
      const n = { ...m }
      for (let h = faixa.de; h < faixa.ate; h++) n[h] = Math.max(0, faixa.valor)
      return n
    })
  }

  async function enviar() {
    // Envia só as horas alteradas aqui
    await executar(() => repo.atualizarMinimos(Object.fromEntries(horasAlteradas.map((h) => [h, minimos[h]]))))
    setBase(minimos)
    setSalvo(true)
  }

  return (
    <div className="painel">
      <div className="painel-topo">
        <h2>Mínimo de funcionários por hora</h2>
        <div className="botoes">
          {salvo && !horasAlteradas.length && <span className="ok-salvo">✓ Salvo</span>}
          <button className="btn primario" onClick={enviar} disabled={!horasAlteradas.length}>
            Salvar mínimos
          </button>
        </div>
      </div>
      <p className="sub" style={{ marginBottom: 10 }}>
        Vale para todos os dias, apenas nas horas em que a padaria estiver aberta.
      </p>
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
        <input type="number" min={0} max={50} value={faixa.valor} onChange={(e) => setFaixa({ ...faixa, valor: Number(e.target.value) })} />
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
  )
}

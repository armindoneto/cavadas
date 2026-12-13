import { useMemo, useState, type FormEvent } from 'react'
import type { Indisponibilidade } from '../../types'
import type { DadosEscala } from '../../data/useEscala'
import { repo } from '../../data'
import { Modal } from '../../components/Modal'
import { formatarData, hojeISO, parseData } from '../../utils/format'
import { DIAS_SEMANA_CURTO, descreverIndisponibilidade, listaDiasSemana, minutos } from '../../utils/escala'

type Periodo = 'futuras' | 'passadas' | 'todas'

export function IndisponibilidadesPage({ escala }: { escala: DadosEscala }) {
  const { funcionarios, indisponibilidades, recarregar } = escala
  const [filtroFunc, setFiltroFunc] = useState('')
  const [periodo, setPeriodo] = useState<Periodo>('futuras')
  const [editando, setEditando] = useState<Indisponibilidade | null>(null)
  const [modalAberto, setModalAberto] = useState(false)
  const hoje = hojeISO()

  const nomePorId = useMemo(() => new Map(funcionarios.map((f) => [f.id, f.nome])), [funcionarios])

  const lista = indisponibilidades
    .filter((i) => !filtroFunc || i.funcionarioId === filtroFunc)
    .filter((i) => (periodo === 'futuras' ? !i.dataFim || i.dataFim >= hoje : periodo === 'passadas' ? !!i.dataFim && i.dataFim < hoje : true))
    .sort((a, b) => (periodo === 'passadas' ? b.dataInicio.localeCompare(a.dataInicio) : a.dataInicio.localeCompare(b.dataInicio)))

  async function remover(i: Indisponibilidade) {
    if (!confirm('Excluir esta indisponibilidade?')) return
    await repo.removerIndisponibilidade(i.id)
    await recarregar()
  }

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Indisponibilidades</h1>
          <p className="sub">Folgas, férias, consultas e horários em que o funcionário não pode trabalhar</p>
        </div>
        <button
          className="btn primario"
          onClick={() => {
            setEditando(null)
            setModalAberto(true)
          }}
          disabled={funcionarios.length === 0}
        >
          + Lançar indisponibilidade
        </button>
      </header>

      <div className="barra-filtros">
        <select value={filtroFunc} onChange={(e) => setFiltroFunc(e.target.value)}>
          <option value="">Todos os funcionários</option>
          {funcionarios.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>
        <div className="chips">
          {(['futuras', 'passadas', 'todas'] as Periodo[]).map((p) => (
            <button key={p} className={`chip ${periodo === p ? 'ativo' : ''}`} onClick={() => setPeriodo(p)}>
              {p === 'futuras' ? 'Atuais e futuras' : p === 'passadas' ? 'Passadas' : 'Todas'}
            </button>
          ))}
        </div>
      </div>

      {funcionarios.length === 0 ? (
        <div className="vazio">Cadastre funcionários primeiro para lançar indisponibilidades.</div>
      ) : lista.length === 0 ? (
        <div className="vazio">Nenhuma indisponibilidade encontrada.</div>
      ) : (
        <table className="tabela cartoes-celular">
          <thead>
            <tr>
              <th>Funcionário</th>
              <th>Período</th>
              <th>Motivo</th>
              <th className="acoes"></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((i) => (
              <tr key={i.id}>
                <td className="cartao-titulo">{nomePorId.get(i.funcionarioId) ?? '—'}</td>
                <td data-rotulo="Período">
                  {i.diasSemana?.length ? <span className="badge semanal">Semanal</span> : null}{' '}
                  <span className={`badge ${i.diaInteiro ? 'atrasada' : 'proxima'}`}>{i.diaInteiro ? 'Dia inteiro' : 'Parcial'}</span>{' '}
                  {descreverIndisponibilidade(i)}
                </td>
                <td data-rotulo="Motivo">{i.motivo || <span className="sub">—</span>}</td>
                <td className="acoes">
                  <button
                    className="btn pequeno"
                    onClick={() => {
                      setEditando(i)
                      setModalAberto(true)
                    }}
                  >
                    Editar
                  </button>
                  <button className="btn pequeno perigo" onClick={() => remover(i)}>
                    Excluir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Modal titulo={editando ? 'Editar indisponibilidade' : 'Lançar indisponibilidade'} aberto={modalAberto} onFechar={() => setModalAberto(false)}>
        <IndisponibilidadeForm
          key={editando?.id ?? 'nova'}
          escala={escala}
          indisp={editando}
          funcionarioInicial={filtroFunc}
          onSalvo={async () => {
            await recarregar()
            setModalAberto(false)
          }}
        />
      </Modal>
    </section>
  )
}

interface FormProps {
  escala: DadosEscala
  indisp: Indisponibilidade | null
  funcionarioInicial?: string
  dataInicial?: string
  onSalvo: () => void
}

export function IndisponibilidadeForm({ escala, indisp, funcionarioInicial = '', dataInicial, onSalvo }: FormProps) {
  const hoje = dataInicial ?? hojeISO()
  const [funcionarioId, setFuncionarioId] = useState(indisp?.funcionarioId ?? funcionarioInicial)
  const [dataInicio, setDataInicio] = useState(indisp?.dataInicio ?? hoje)
  const [dataFim, setDataFim] = useState(indisp?.dataFim ?? hoje)
  // Repetição semanal: dias da semana marcados; sem data final = continua até ser removida
  const [semanal, setSemanal] = useState(!!indisp?.diasSemana?.length)
  const [diasSemana, setDiasSemana] = useState<number[]>(
    indisp?.diasSemana?.length ? indisp.diasSemana : [parseData(indisp?.dataInicio ?? hoje).getDay()],
  )
  const [temFim, setTemFim] = useState(indisp ? !!indisp.dataFim : false)
  const [diaInteiro, setDiaInteiro] = useState(indisp?.diaInteiro ?? true)
  const [horaInicio, setHoraInicio] = useState(indisp?.horaInicio ?? '08:00')
  const [horaFim, setHoraFim] = useState(indisp?.horaFim ?? '12:00')
  const [motivo, setMotivo] = useState(indisp?.motivo ?? '')
  const [erro, setErro] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!funcionarioId) return setErro('Selecione o funcionário.')
    const fim = semanal && !temFim ? null : dataFim
    if (!dataInicio) return setErro('Informe a data de início.')
    if (fim === null && !semanal) return setErro('Informe a data final.')
    if (fim !== null && !fim) return setErro('Informe a data final.')
    if (fim && fim < dataInicio) return setErro('A data final deve ser igual ou posterior à inicial.')
    if (semanal && !diasSemana.length) return setErro('Marque pelo menos um dia da semana.')
    if (!diaInteiro && minutos(horaFim) <= minutos(horaInicio)) return setErro('O horário final deve ser depois do inicial.')
    const dados = {
      funcionarioId,
      dataInicio,
      dataFim: fim,
      diasSemana: semanal ? [...diasSemana].sort() : null,
      diaInteiro,
      horaInicio: diaInteiro ? null : horaInicio,
      horaFim: diaInteiro ? null : horaFim,
      motivo: motivo.trim() || undefined,
    }
    if (indisp) await repo.atualizarIndisponibilidade(indisp.id, dados)
    else await repo.criarIndisponibilidade(dados)
    onSalvo()
  }

  return (
    <form className="form" onSubmit={salvar}>
      <label>
        Funcionário
        <select value={funcionarioId} onChange={(e) => setFuncionarioId(e.target.value)}>
          <option value="" disabled>
            Selecione
          </option>
          {escala.funcionarios
            .filter((f) => f.ativo || f.id === funcionarioId)
            .map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
        </select>
      </label>
      <div className="segmentado">
        <button type="button" className={!semanal ? 'ativo' : ''} onClick={() => setSemanal(false)}>
          Período (datas)
        </button>
        <button type="button" className={semanal ? 'ativo' : ''} onClick={() => setSemanal(true)}>
          Dias da semana
        </button>
      </div>
      {semanal && (
        <div>
          <p className="rotulo-campo">Repetir toda semana em</p>
          <div className="chips dias-semana">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button
                key={d}
                type="button"
                className={`chip ${diasSemana.includes(d) ? 'ativo' : ''}`}
                onClick={() => setDiasSemana((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))}
              >
                {DIAS_SEMANA_CURTO[d]}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grade-2">
        <label>
          {semanal ? 'A partir de' : 'De'}
          <input
            type="date"
            value={dataInicio}
            onChange={(e) => {
              setDataInicio(e.target.value)
              if (!dataFim || dataFim < e.target.value) setDataFim(e.target.value)
            }}
          />
        </label>
        <label>
          {semanal ? 'Até (opcional)' : 'Até'}
          {semanal && !temFim ? (
            <button
              type="button"
              className="btn btn-campo"
              onClick={() => {
                setTemFim(true)
                if (!dataFim || dataFim < dataInicio) setDataFim(dataInicio)
              }}
            >
              Sem data para terminar · definir
            </button>
          ) : (
            <input type="date" value={dataFim ?? ''} min={dataInicio} onChange={(e) => setDataFim(e.target.value)} />
          )}
        </label>
      </div>
      <div className="segmentado">
        <button type="button" className={diaInteiro ? 'ativo' : ''} onClick={() => setDiaInteiro(true)}>
          Dia inteiro
        </button>
        <button type="button" className={!diaInteiro ? 'ativo' : ''} onClick={() => setDiaInteiro(false)}>
          Só algumas horas
        </button>
      </div>
      {!diaInteiro && (
        <div className="grade-2">
          <label>
            Das
            <input type="time" value={horaInicio} onChange={(e) => setHoraInicio(e.target.value)} />
          </label>
          <label>
            Até
            <input type="time" value={horaFim} onChange={(e) => setHoraFim(e.target.value)} />
          </label>
        </div>
      )}
      {semanal && temFim && (
        <button type="button" className="btn link pequeno-link" onClick={() => setTemFim(false)}>
          Remover data final
        </button>
      )}
      {semanal && diasSemana.length > 0 && (
        <p className="nota-form">
          Vale toda {listaDiasSemana(diasSemana)}
          {diaInteiro ? ', o dia inteiro' : `, das ${horaInicio} às ${horaFim}`}
          {temFim && dataFim ? `, até ${formatarData(dataFim)}` : ', sem data para terminar'}.
        </p>
      )}
      {!semanal && !diaInteiro && dataInicio !== dataFim && <p className="sub">Esse horário vale para cada dia do período.</p>}
      <label>
        Motivo <span className="sub">(opcional)</span>
        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: Férias, consulta médica, folga" />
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

import { useMemo, useState, type FormEvent } from 'react'
import type { DadosControle } from '../../data/useControle'
import { repo } from '../../data'
import { formatarData, formatarMoeda, hojeISO, mascaraValor, nomeDoMes, parseValor } from '../../utils/format'
import { deslocarDia, nomeDiaSemana } from '../../utils/escala'
import { diasComCaixa, resumoCaixa } from '../../utils/caixa'

interface Props {
  controle: DadosControle
}

const paraTexto = (v: number | null) => (v === null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const moedaOuTraco = (v: number | null) => (v === null ? '—' : formatarMoeda(v))
const curto = (d: string) => formatarData(d).slice(0, 5)

export function CaixaPage({ controle }: Props) {
  const { caixaDias, retiradas, recarregar } = controle
  const [data, setData] = useState(hojeISO())
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const resumo = useMemo(() => resumoCaixa(caixaDias, retiradas, data), [caixaDias, retiradas, data])
  const mes = data.slice(0, 7)
  const historico = useMemo(
    () => diasComCaixa(caixaDias, retiradas, mes).map((d) => resumoCaixa(caixaDias, retiradas, d)),
    [caixaDias, retiradas, mes],
  )

  async function acao(f: () => Promise<unknown>) {
    setSalvando(true)
    setErro('')
    try {
      await f()
      return true
    } catch (e) {
      setErro((e as Error).message)
      return false
    } finally {
      await recarregar()
      setSalvando(false)
    }
  }

  const totalMesRetiradas = historico.reduce((s, r) => s + r.totalRetiradas, 0)
  const totalMesEntrou = historico.reduce((s, r) => s + (r.entrou ?? 0), 0)
  const diferencaAjuste =
    resumo.origemInicial === 'ajuste' && resumo.finalAnterior !== null && resumo.inicial !== null
      ? Math.round((resumo.inicial - resumo.finalAnterior) * 100) / 100
      : 0

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Caixa</h1>
          <p className="sub">Controle diário do dinheiro em caixa: valor inicial, retiradas e valor final.</p>
        </div>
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
        {data !== hojeISO() && (
          <button className="chip" onClick={() => setData(hojeISO())}>
            Hoje
          </button>
        )}
      </div>

      {erro && <p className="erro">{erro}</p>}

      <div className="caixa-dia">
        <ValorInicial
          key={`ini-${data}-${resumo.inicial}-${resumo.origemInicial}`}
          resumo={resumo}
          diferenca={diferencaAjuste}
          salvando={salvando}
          salvar={(v) => acao(() => repo.salvarCaixaDia(data, { valorInicial: v }))}
        />

        <div className="cartao caixa-bloco caixa-retiradas">
          <span className="cartao-rotulo">Retiradas</span>
          <strong>{resumo.totalRetiradas ? `− ${formatarMoeda(resumo.totalRetiradas)}` : formatarMoeda(0)}</strong>
          {resumo.retiradas.length > 0 && (
            <ul className="lista-retiradas">
              {resumo.retiradas.map((r) => (
                <li key={r.id}>
                  <span>{r.descricao || 'Retirada'}</span>
                  <strong>{formatarMoeda(r.valor)}</strong>
                  <button
                    className="btn pequeno perigo"
                    aria-label="Excluir retirada"
                    title="Excluir retirada"
                    disabled={salvando}
                    onClick={() =>
                      confirm(`Excluir a retirada de ${formatarMoeda(r.valor)}${r.descricao ? ` (${r.descricao})` : ''}?`) &&
                      acao(() => repo.removerRetirada(r.id))
                    }
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <NovaRetirada key={`ret-${data}`} salvando={salvando} salvar={(valor, descricao) => acao(() => repo.criarRetirada({ data, valor, descricao }))} />
        </div>

        <ValorFinal
          key={`fim-${data}-${resumo.final}`}
          final={resumo.final}
          salvando={salvando}
          salvar={(v) => acao(() => repo.salvarCaixaDia(data, { valorFinal: v }))}
        />
      </div>

      <div className={`caixa-resumo ${resumo.entrou !== null && resumo.entrou < 0 ? 'negativo' : ''}`}>
        {resumo.entrou !== null ? (
          <>
            <span>
              Final {formatarMoeda(resumo.final!)} − inicial {moedaOuTraco(resumo.inicial)} + retiradas {formatarMoeda(resumo.totalRetiradas)}
            </span>
            <strong>
              {resumo.entrou >= 0 ? 'Entrou no caixa no dia: ' : 'Faltou no caixa: '}
              {formatarMoeda(Math.abs(resumo.entrou))}
            </strong>
          </>
        ) : (
          <span>
            {resumo.final === null
              ? 'Quando o caixa do dia for fechado, informe o valor final. Ele será o valor inicial do dia seguinte.'
              : 'Informe o valor inicial para calcular quanto entrou no dia.'}
          </span>
        )}
      </div>

      <h2 className="caixa-titulo-historico">Dias de {nomeDoMes(mes).toLowerCase()}</h2>
      {historico.length === 0 ? (
        <div className="vazio">Nenhum lançamento de caixa neste mês.</div>
      ) : (
        <table className="tabela cartoes-celular tabela-caixa">
          <thead>
            <tr>
              <th>Dia</th>
              <th className="num">Inicial</th>
              <th className="num">Retiradas</th>
              <th className="num">Final</th>
              <th className="num">Entrou no dia</th>
            </tr>
          </thead>
          <tbody>
            {historico.map((r) => (
              <tr key={r.data} className={`clicavel ${r.data === data ? 'selecionada' : ''}`} onClick={() => setData(r.data)} title="Abrir este dia">
                <td className="cartao-titulo">
                  <strong>{curto(r.data)}</strong> <span className="sub">{nomeDiaSemana(r.data)}</span>
                </td>
                <td data-rotulo="Inicial" className="num">
                  {moedaOuTraco(r.inicial)}
                </td>
                <td data-rotulo="Retiradas" className="num">
                  {r.totalRetiradas ? formatarMoeda(r.totalRetiradas) : '—'}
                </td>
                <td data-rotulo="Final" className="num">
                  {r.final === null ? <span className="badge aberta">Não fechado</span> : formatarMoeda(r.final)}
                </td>
                <td data-rotulo="Entrou no dia" className={`num ${r.entrou !== null && r.entrou < 0 ? 'valor-negativo' : ''}`}>
                  <strong>{moedaOuTraco(r.entrou)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="cartao-titulo">
                <strong>Total do mês</strong>
              </td>
              <td className="num" />
              <td data-rotulo="Retiradas" className="num">
                <strong>{formatarMoeda(totalMesRetiradas)}</strong>
              </td>
              <td className="num" />
              <td data-rotulo="Entrou no mês" className="num">
                <strong>{formatarMoeda(totalMesEntrou)}</strong>
              </td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  )
}

/* ---------- Blocos do dia ---------- */

function CampoValor({ inicial, onSalvar, onCancelar, salvando, rotuloBotao, autoFocus }: {
  inicial: number | null
  onSalvar: (v: number) => void
  onCancelar?: () => void
  salvando: boolean
  rotuloBotao: string
  autoFocus?: boolean
}) {
  const [texto, setTexto] = useState(paraTexto(inicial))
  const [erro, setErro] = useState('')
  function enviar(e: FormEvent) {
    e.preventDefault()
    const v = texto.trim() ? parseValor(texto) : NaN
    if (Number.isNaN(v)) return setErro('Informe o valor.')
    setErro('')
    onSalvar(v)
  }
  return (
    <form className="caixa-campo" onSubmit={enviar}>
      <input
        inputMode="decimal"
        placeholder="0,00"
        value={texto}
        autoFocus={autoFocus}
        onChange={(e) => setTexto(mascaraValor(e.target.value))}
        aria-label="Valor (R$)"
      />
      <button className="btn primario pequeno" disabled={salvando}>
        {rotuloBotao}
      </button>
      {onCancelar && (
        <button type="button" className="btn pequeno" onClick={onCancelar}>
          Cancelar
        </button>
      )}
      {erro && <span className="erro-campo">{erro}</span>}
    </form>
  )
}

function ValorInicial({ resumo, diferenca, salvando, salvar }: {
  resumo: ReturnType<typeof resumoCaixa>
  diferenca: number
  salvando: boolean
  salvar: (v: number | null) => Promise<boolean>
}) {
  const semValor = resumo.inicial === null
  const [editando, setEditando] = useState(false)
  return (
    <div className="cartao caixa-bloco">
      <span className="cartao-rotulo">Valor inicial</span>
      {semValor || editando ? (
        <>
          {semValor && <span className="sub">Primeiro dia: informe o dinheiro em caixa no início do dia.</span>}
          <CampoValor
            inicial={resumo.inicial}
            salvando={salvando}
            rotuloBotao="Salvar"
            autoFocus={editando}
            onSalvar={async (v) => (await salvar(v)) && setEditando(false)}
            onCancelar={editando ? () => setEditando(false) : undefined}
          />
          {editando && resumo.origemInicial === 'ajuste' && resumo.diaAnterior && (
            <button className="btn link" onClick={async () => (await salvar(null)) && setEditando(false)}>
              Usar o valor final de {curto(resumo.diaAnterior)} ({formatarMoeda(resumo.finalAnterior!)})
            </button>
          )}
        </>
      ) : (
        <>
          <strong>{formatarMoeda(resumo.inicial!)}</strong>
          <span className="sub">
            {resumo.origemInicial === 'anterior' ? `valor final de ${curto(resumo.diaAnterior!)}` : 'ajustado à mão'}
            {' · '}
            <button className="btn link" onClick={() => setEditando(true)}>
              Ajustar
            </button>
          </span>
          {diferenca !== 0 && (
            <span className="caixa-aviso">
              {diferenca > 0 ? '+' : '−'} {formatarMoeda(Math.abs(diferenca))} em relação ao fechamento de {curto(resumo.diaAnterior!)}
            </span>
          )}
        </>
      )}
    </div>
  )
}

function ValorFinal({ final, salvando, salvar }: { final: number | null; salvando: boolean; salvar: (v: number | null) => Promise<boolean> }) {
  const [editando, setEditando] = useState(false)
  return (
    <div className={`cartao caixa-bloco ${final !== null ? 'paga' : ''}`}>
      <span className="cartao-rotulo">Valor final</span>
      {final === null || editando ? (
        <>
          {final === null && <span className="sub">Dinheiro em caixa no fechamento do dia.</span>}
          <CampoValor
            inicial={final}
            salvando={salvando}
            rotuloBotao={final === null ? 'Fechar o caixa' : 'Salvar'}
            autoFocus={editando}
            onSalvar={async (v) => (await salvar(v)) && setEditando(false)}
            onCancelar={editando ? () => setEditando(false) : undefined}
          />
          {editando && (
            <button
              className="btn link perigo"
              onClick={async () => confirm('Apagar o valor final deste dia (o caixa volta a ficar aberto)?') && (await salvar(null)) && setEditando(false)}
            >
              Apagar o valor final
            </button>
          )}
        </>
      ) : (
        <>
          <strong>{formatarMoeda(final)}</strong>
          <span className="sub">
            caixa fechado ·{' '}
            <button className="btn link" onClick={() => setEditando(true)}>
              Alterar
            </button>
          </span>
        </>
      )}
    </div>
  )
}

function NovaRetirada({ salvando, salvar }: { salvando: boolean; salvar: (valor: number, descricao: string | null) => Promise<boolean> }) {
  const [valor, setValor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [erro, setErro] = useState('')
  async function enviar(e: FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!valor || Number.isNaN(v) || v <= 0) return setErro('Informe o valor da retirada.')
    setErro('')
    if (await salvar(v, descricao.trim() || null)) {
      setValor('')
      setDescricao('')
    }
  }
  return (
    <form className="caixa-campo nova-retirada" onSubmit={enviar}>
      <input inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(mascaraValor(e.target.value))} aria-label="Valor da retirada (R$)" />
      <input placeholder="Motivo (opcional)" value={descricao} onChange={(e) => setDescricao(e.target.value)} aria-label="Motivo da retirada" />
      <button className="btn pequeno" disabled={salvando}>
        + Retirada
      </button>
      {erro && <span className="erro-campo">{erro}</span>}
    </form>
  )
}

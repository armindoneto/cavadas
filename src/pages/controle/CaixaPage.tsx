import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { DadosControle } from '../../data/useControle'
import { repo } from '../../data'
import { formatarData, formatarMoeda, hojeISO, mascaraValor, nomeDoMes, parseValor } from '../../utils/format'
import { deslocarDia, nomeDiaSemana } from '../../utils/escala'
import { calcularFechamento, diasComCaixa, resumoCaixa, somaVendas, type ResumoCaixa } from '../../utils/caixa'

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

  const somaMes = (f: (r: ResumoCaixa) => number) => historico.reduce((t, r) => t + (r.fechado ? f(r) : 0), 0)
  const totalMesRetiradas = historico.reduce((t, r) => t + r.totalRetiradas, 0)
  const diferencaAjuste =
    resumo.origemInicial === 'ajuste' && resumo.fechamentoAnterior !== null && resumo.inicial !== null
      ? Math.round((resumo.inicial - resumo.fechamentoAnterior) * 100) / 100
      : 0

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Caixa</h1>
          <p className="sub">Controle diário do caixa: valor inicial, retiradas e fechamento com as vendas do dia.</p>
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

        <div className={`cartao caixa-bloco caixa-retiradas ${resumo.totalRetiradas ? 'com-retirada' : ''}`}>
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

        <Fechamento
          key={`fim-${data}-${resumo.fechado}-${resumo.totalVendas}`}
          resumo={resumo}
          salvando={salvando}
          salvar={(campos) => acao(() => repo.salvarCaixaDia(data, campos))}
        />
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
              <th className="num">Dinheiro</th>
              <th className="num">Máquina</th>
              <th className="num">Pix direto</th>
              <th className="num">Pix máquina</th>
              <th className="num">Vendas</th>
              <th className="num">Retiradas</th>
              <th className="num">Fechamento</th>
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
                {r.fechado ? (
                  <>
                    <td data-rotulo="Dinheiro" className="num">{formatarMoeda(r.vendas.dinheiro)}</td>
                    <td data-rotulo="Máquina" className="num">{formatarMoeda(r.vendas.maquina)}</td>
                    <td data-rotulo="Pix direto" className="num">{formatarMoeda(r.vendas.pixDireto)}</td>
                    <td data-rotulo="Pix máquina" className="num">{formatarMoeda(r.vendas.pixMaquina)}</td>
                    <td data-rotulo="Vendas" className="num">
                      <strong>{formatarMoeda(r.totalVendas)}</strong>
                    </td>
                  </>
                ) : (
                  <td colSpan={5} className="num caixa-aberto-celula">
                    <span className="badge aberta">Caixa não fechado</span>
                  </td>
                )}
                <td data-rotulo="Retiradas" className="num">
                  {r.totalRetiradas ? `− ${formatarMoeda(r.totalRetiradas)}` : '—'}
                </td>
                <td data-rotulo="Fechamento" className="num">
                  <strong>{moedaOuTraco(r.fechamento)}</strong>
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
              <td data-rotulo="Dinheiro" className="num">{formatarMoeda(somaMes((r) => r.vendas.dinheiro))}</td>
              <td data-rotulo="Máquina" className="num">{formatarMoeda(somaMes((r) => r.vendas.maquina))}</td>
              <td data-rotulo="Pix direto" className="num">{formatarMoeda(somaMes((r) => r.vendas.pixDireto))}</td>
              <td data-rotulo="Pix máquina" className="num">{formatarMoeda(somaMes((r) => r.vendas.pixMaquina))}</td>
              <td data-rotulo="Vendas" className="num">
                <strong>{formatarMoeda(somaMes((r) => r.totalVendas))}</strong>
              </td>
              <td data-rotulo="Retiradas" className="num">
                <strong>{formatarMoeda(totalMesRetiradas)}</strong>
              </td>
              <td className="num" />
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
  resumo: ResumoCaixa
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
              Usar o fechamento de {curto(resumo.diaAnterior)} ({formatarMoeda(resumo.fechamentoAnterior!)})
            </button>
          )}
        </>
      ) : (
        <>
          <strong>{formatarMoeda(resumo.inicial!)}</strong>
          <span className="sub">
            {resumo.origemInicial === 'anterior' ? `fechamento de ${curto(resumo.diaAnterior!)}` : 'ajustado à mão'}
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

type CamposFechamento = Parameters<typeof repo.salvarCaixaDia>[1]

const CAMPOS_VENDA = [
  ['dinheiro', 'Vendas no dinheiro'],
  ['maquina', 'Vendas na máquina'],
  ['pixDireto', 'Pix direto'],
  ['pixMaquina', 'Pix na máquina'],
] as const

function Fechamento({ resumo, salvando, salvar }: { resumo: ResumoCaixa; salvando: boolean; salvar: (c: CamposFechamento) => Promise<boolean> }) {
  const [editando, setEditando] = useState(false)
  // Reaberto: os valores já informados continuam nos campos
  const preencher = resumo.fechado || resumo.totalVendas > 0
  const [textos, setTextos] = useState(() => ({
    dinheiro: preencher ? paraTexto(resumo.vendas.dinheiro) : '',
    maquina: preencher ? paraTexto(resumo.vendas.maquina) : '',
    pixDireto: preencher ? paraTexto(resumo.vendas.pixDireto) : '',
    pixMaquina: preencher ? paraTexto(resumo.vendas.pixMaquina) : '',
  }))
  const [erro, setErro] = useState('')
  // O aviso "informe o valor inicial" some quando ele é informado
  useEffect(() => {
    if (resumo.inicial !== null) setErro('')
  }, [resumo.inicial])
  const valor = (t: string) => (t.trim() ? parseValor(t) : 0)
  const vendas = { dinheiro: valor(textos.dinheiro), maquina: valor(textos.maquina), pixDireto: valor(textos.pixDireto), pixMaquina: valor(textos.pixMaquina) }
  const invalido = Object.values(vendas).some((v) => Number.isNaN(v))
  const totalVendas = invalido ? 0 : somaVendas(vendas)
  const previa = resumo.inicial === null || invalido ? null : calcularFechamento(resumo.inicial, totalVendas, resumo.totalRetiradas)
  const formAberto = !resumo.fechado || editando

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (resumo.inicial === null) return setErro('Informe o valor inicial antes de fechar o caixa.')
    if (invalido) return setErro('Confira os valores informados.')
    if (!Object.values(textos).some((t) => t.trim()) && !confirm('Fechar o caixa sem nenhuma venda?')) return
    setErro('')
    const ok = await salvar({
      vendasDinheiro: vendas.dinheiro,
      vendasMaquina: vendas.maquina,
      pixDireto: vendas.pixDireto,
      pixMaquina: vendas.pixMaquina,
      fechadoEm: new Date().toISOString(),
    })
    if (ok) setEditando(false)
  }

  return (
    <div className={`cartao caixa-bloco caixa-fechamento ${resumo.fechado ? 'paga' : ''}`}>
      <span className="cartao-rotulo">Fechamento do caixa</span>
      {formAberto ? (
        <form onSubmit={enviar} className="form-fechamento">
          <div className="caixa-vendas">
            {CAMPOS_VENDA.map(([id, rotulo]) => (
              <label key={id}>
                {rotulo}
                <input
                  inputMode="decimal"
                  placeholder="0,00"
                  value={textos[id]}
                  onChange={(ev) => setTextos((t) => ({ ...t, [id]: mascaraValor(ev.target.value) }))}
                />
              </label>
            ))}
          </div>
          <ContaFechamento inicial={resumo.inicial} vendas={totalVendas} retiradas={resumo.totalRetiradas} fechamento={previa} />
          <div className="caixa-campo">
            <button className="btn primario" disabled={salvando}>
              {resumo.fechado ? 'Salvar' : 'Fechar o caixa'}
            </button>
            {editando && (
              <button type="button" className="btn" onClick={() => setEditando(false)}>
                Cancelar
              </button>
            )}
            {erro && <span className="erro-campo">{erro}</span>}
          </div>
        </form>
      ) : (
        <>
          <div className="caixa-vendas fechado">
            {CAMPOS_VENDA.map(([id, rotulo]) => (
              <div key={id}>
                <span className="cartao-rotulo">{rotulo}</span>
                <span>{formatarMoeda(resumo.vendas[id])}</span>
              </div>
            ))}
          </div>
          <ContaFechamento inicial={resumo.inicial} vendas={resumo.totalVendas} retiradas={resumo.totalRetiradas} fechamento={resumo.fechamento} />
          <span className="sub">
            caixa fechado ·{' '}
            <button className="btn link" onClick={() => setEditando(true)}>
              Alterar valores
            </button>
            {' · '}
            <button
              className="btn link perigo"
              disabled={salvando}
              onClick={() => confirm('Reabrir o caixa deste dia? O fechamento deixa de valer até fechar de novo.') && salvar({ fechadoEm: null })}
            >
              Reabrir
            </button>
          </span>
        </>
      )}
    </div>
  )
}

function ContaFechamento({ inicial, vendas, retiradas, fechamento }: { inicial: number | null; vendas: number; retiradas: number; fechamento: number | null }) {
  return (
    <div className="conta-fechamento">
      <span>Inicial {moedaOuTraco(inicial)}</span>
      <span>+ vendas {formatarMoeda(vendas)}</span>
      {retiradas > 0 && <span className="retirada">− retiradas {formatarMoeda(retiradas)}</span>}
      <strong>= {fechamento === null ? '—' : formatarMoeda(fechamento)}</strong>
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

import { useMemo, useState, type FormEvent } from 'react'
import type { CaixaDia, OrigemCaixa } from '../../types'
import type { DadosControle } from '../../data/useControle'
import { repo } from '../../data'
import { formatarData, formatarMoeda, hojeISO, mascaraValor, nomeDoMes, parseValor } from '../../utils/format'
import { deslocarDia, nomeDiaSemana } from '../../utils/escala'
import {
  calcularFechamento,
  diasComCaixa,
  NOME_SALDO,
  OUTRO,
  resumoCaixa,
  vendasConta,
  type ResumoCaixa,
  type SaldoDia,
} from '../../utils/caixa'

interface Props {
  controle: DadosControle
}

type Vendas = ResumoCaixa['vendas']
type CamposDia = Partial<Omit<CaixaDia, 'id' | 'data' | 'atualizadoEm'>>

const paraTexto = (v: number | null) => (v === null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const moedaOuTraco = (v: number | null) => (v === null ? '—' : formatarMoeda(v))
const curto = (d: string) => formatarData(d).slice(0, 5)
/** Valor com sinal para movimentos (ex.: "+ R$ 10,00", "− R$ 5,00") */
const comSinal = (v: number) => (v === 0 ? '—' : `${v > 0 ? '+' : '−'} ${formatarMoeda(Math.abs(v))}`)
const movimentoOutros = (s: SaldoDia) => Math.round((s.transfEntrada - s.retiradas - s.transfSaida) * 100) / 100

const ICONE: Record<OrigemCaixa, string> = { caixa: '💵', conta: '🏦' }

export function CaixaPage({ controle }: Props) {
  const { caixaDias, retiradas, recarregar } = controle
  const [data, setData] = useState(hojeISO())
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  // Vendas sendo digitadas no fechamento (para mostrar a prévia nos saldos)
  const [rascunho, setRascunho] = useState<{ data: string; vendas: Vendas } | null>(null)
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
  const salvarDia = (campos: CamposDia) => acao(() => repo.salvarCaixaDia(data, campos))

  const vendasPrevia = rascunho?.data === data && !resumo.fechado ? rascunho.vendas : null
  const previa = (qual: OrigemCaixa) => {
    const s = resumo[qual]
    if (!vendasPrevia || s.inicial === null) return null
    return calcularFechamento({ ...s, vendas: qual === 'caixa' ? vendasPrevia.dinheiro : vendasConta(vendasPrevia) }, s.inicial)
  }

  const somaMes = (f: (r: ResumoCaixa) => number) => historico.reduce((t, r) => t + (r.fechado ? f(r) : 0), 0)
  const somaMovMes = (qual: OrigemCaixa) => historico.reduce((t, r) => t + movimentoOutros(r[qual]), 0)

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Caixa</h1>
          <p className="sub">Controle diário do caixa (dinheiro) e da conta (máquina e pix): valores iniciais, retiradas e fechamento.</p>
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
        {(['caixa', 'conta'] as OrigemCaixa[]).map((qual) => (
          <CartaoSaldo
            key={`${qual}-${data}-${resumo[qual].inicial}-${resumo[qual].origemInicial}`}
            qual={qual}
            saldo={resumo[qual]}
            diaAnterior={resumo.diaAnterior}
            fechado={resumo.fechado}
            previa={previa(qual)}
            vendasPrevia={vendasPrevia ? (qual === 'caixa' ? vendasPrevia.dinheiro : vendasConta(vendasPrevia)) : null}
            salvando={salvando}
            salvarInicial={(v) => salvarDia(qual === 'caixa' ? { valorInicial: v } : { valorInicialConta: v })}
          />
        ))}

        <Retiradas key={`ret-${data}`} resumo={resumo} salvando={salvando} acao={acao} data={data} />

        <Fechamento
          key={`fim-${data}-${resumo.fechado}-${resumo.caixa.vendas}-${resumo.conta.vendas}`}
          resumo={resumo}
          salvando={salvando}
          salvar={salvarDia}
          aoDigitar={(vendas) => setRascunho({ data, vendas })}
        />
      </div>

      <h2 className="caixa-titulo-historico">Dias de {nomeDoMes(mes).toLowerCase()}</h2>
      {historico.length === 0 ? (
        <div className="vazio">Nenhum lançamento neste mês.</div>
      ) : (
        <table className="tabela cartoes-celular tabela-caixa">
          <thead>
            <tr className="grupo-colunas">
              <th rowSpan={2}>Dia</th>
              <th colSpan={4} className="grupo-caixa">
                {ICONE.caixa} Caixa
              </th>
              <th colSpan={4} className="grupo-conta">
                {ICONE.conta} Conta
              </th>
            </tr>
            <tr>
              {(['caixa', 'conta'] as OrigemCaixa[]).map((qual) => (
                <ColunasSaldo key={qual} qual={qual} />
              ))}
            </tr>
          </thead>
          <tbody>
            {historico.map((r) => (
              <tr key={r.data} className={`clicavel ${r.data === data ? 'selecionada' : ''}`} onClick={() => setData(r.data)} title="Abrir este dia">
                <td className="cartao-titulo">
                  <strong>{curto(r.data)}</strong> <span className="sub">{nomeDiaSemana(r.data)}</span>
                  {!r.fechado && <span className="badge aberta">Não fechado</span>}
                </td>
                {(['caixa', 'conta'] as OrigemCaixa[]).map((qual) => {
                  const s = r[qual]
                  const nome = NOME_SALDO[qual]
                  return (
                    <ValoresSaldo
                      key={qual}
                      qual={qual}
                      celulas={[
                        [`${nome} · inicial`, moedaOuTraco(s.inicial)],
                        [
                          `${nome} · vendas`,
                          r.fechado ? formatarMoeda(s.vendas) : '—',
                          qual === 'conta' && r.fechado
                            ? `Máquina ${formatarMoeda(r.vendas.maquina)} · Pix direto ${formatarMoeda(r.vendas.pixDireto)} · Pix na máquina ${formatarMoeda(r.vendas.pixMaquina)}`
                            : undefined,
                        ],
                        [`${nome} · retiradas/transf.`, comSinal(movimentoOutros(s))],
                        [`${nome} · fechamento`, moedaOuTraco(s.fechamento), undefined, true],
                      ]}
                    />
                  )
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="cartao-titulo">
                <strong>Total do mês</strong>
              </td>
              {(['caixa', 'conta'] as OrigemCaixa[]).map((qual) => (
                <ValoresSaldo
                  key={qual}
                  qual={qual}
                  celulas={[
                    ['', ''],
                    [`${NOME_SALDO[qual]} · vendas`, formatarMoeda(somaMes((r) => r[qual].vendas)), undefined, true],
                    [`${NOME_SALDO[qual]} · retiradas/transf.`, comSinal(Math.round(somaMovMes(qual) * 100) / 100), undefined, true],
                    ['', ''],
                  ]}
                />
              ))}
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  )
}

/* ---------- Tabela do mês ---------- */

function ColunasSaldo({ qual }: { qual: OrigemCaixa }) {
  return (
    <>
      <th className={`num inicio-grupo grupo-${qual}`}>Inicial</th>
      <th className={`num grupo-${qual}`}>{qual === 'caixa' ? 'Dinheiro' : 'Vendas'}</th>
      <th className={`num grupo-${qual}`}>Retiradas / transf.</th>
      <th className={`num grupo-${qual}`}>Fechamento</th>
    </>
  )
}

function ValoresSaldo({ qual, celulas }: { qual: OrigemCaixa; celulas: [string, string, string?, boolean?][] }) {
  return (
    <>
      {celulas.map(([rotulo, valor, titulo, forte], i) => (
        <td key={i} data-rotulo={rotulo || undefined} className={`num ${i === 0 ? 'inicio-grupo' : ''} grupo-${qual}`} title={titulo}>
          {valor && (forte ? <strong>{valor}</strong> : valor)}
        </td>
      ))}
    </>
  )
}

/* ---------- Blocos do dia ---------- */

function CampoValor({ inicial, onSalvar, onCancelar, salvando, autoFocus }: {
  inicial: number | null
  onSalvar: (v: number) => void
  onCancelar?: () => void
  salvando: boolean
  autoFocus?: boolean
}) {
  const [texto, setTexto] = useState(paraTexto(inicial))
  const [erro, setErro] = useState('')
  function enviar(e: FormEvent) {
    e.preventDefault()
    const v = texto.trim() ? parseValor(texto) : 0 // vazio = R$ 0,00
    if (Number.isNaN(v)) return setErro('Valor inválido.')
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
        aria-label="Valor inicial (R$)"
      />
      <button className="btn primario pequeno" disabled={salvando}>
        Salvar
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

function CartaoSaldo({ qual, saldo, diaAnterior, fechado, previa, vendasPrevia, salvando, salvarInicial }: {
  qual: OrigemCaixa
  saldo: SaldoDia
  diaAnterior: string | null
  fechado: boolean
  previa: number | null
  vendasPrevia: number | null
  salvando: boolean
  salvarInicial: (v: number | null) => Promise<boolean>
}) {
  const [editando, setEditando] = useState(false)
  const semValor = saldo.inicial === null
  const diferenca =
    saldo.origemInicial === 'ajuste' && saldo.fechamentoAnterior !== null && saldo.inicial !== null
      ? Math.round((saldo.inicial - saldo.fechamentoAnterior) * 100) / 100
      : 0
  const vendas = fechado ? saldo.vendas : vendasPrevia
  const linhas: [string, number | null, string][] = [
    [qual === 'caixa' ? '+ Vendas no dinheiro' : '+ Vendas (máquina e pix)', vendas, ''],
    ['− Retiradas', -saldo.retiradas, 'saida'],
    [`− Transferido ${qual === 'caixa' ? 'para a conta' : 'para o caixa'}`, -saldo.transfSaida, 'saida'],
    [`+ Recebido ${qual === 'caixa' ? 'da conta' : 'do caixa'}`, saldo.transfEntrada, 'entrada'],
  ]
  const valorFinal = fechado ? saldo.fechamento : previa

  return (
    <div className={`cartao caixa-bloco caixa-saldo saldo-${qual} ${fechado ? 'fechado' : ''}`}>
      <h3>
        {ICONE[qual]} {NOME_SALDO[qual]}
      </h3>
      <div className="saldo-inicial">
        <span className="cartao-rotulo">Valor inicial</span>
        {semValor || editando ? (
          <>
            {semValor && <span className="sub">Primeiro dia: informe o valor {qual === 'caixa' ? 'em caixa' : 'na conta'} no início do dia.</span>}
            <CampoValor
              inicial={saldo.inicial}
              salvando={salvando}
              autoFocus={editando}
              onSalvar={async (v) => (await salvarInicial(v)) && setEditando(false)}
              onCancelar={editando ? () => setEditando(false) : undefined}
            />
            {editando && saldo.origemInicial === 'ajuste' && diaAnterior && saldo.fechamentoAnterior !== null && (
              <button className="btn link" onClick={async () => (await salvarInicial(null)) && setEditando(false)}>
                Usar o fechamento de {curto(diaAnterior)} ({formatarMoeda(saldo.fechamentoAnterior)})
              </button>
            )}
          </>
        ) : (
          <>
            <strong>{formatarMoeda(saldo.inicial!)}</strong>
            <span className="sub">
              {saldo.origemInicial === 'anterior' ? `fechamento de ${curto(diaAnterior!)}` : 'ajustado à mão'}
              {' · '}
              <button className="btn link" onClick={() => setEditando(true)}>
                Ajustar
              </button>
            </span>
            {diferenca !== 0 && (
              <span className="caixa-aviso">
                {diferenca > 0 ? '+' : '−'} {formatarMoeda(Math.abs(diferenca))} em relação ao fechamento de {curto(diaAnterior!)}
              </span>
            )}
          </>
        )}
      </div>
      <ul className="saldo-linhas">
        {linhas
          .filter(([, v], i) => i === 0 || v !== 0)
          .map(([rotulo, v, classe]) => (
            <li key={rotulo} className={classe}>
              <span>{rotulo}</span>
              <span>{v === null ? '—' : formatarMoeda(Math.abs(v))}</span>
            </li>
          ))}
      </ul>
      <div className={`saldo-fechamento ${fechado ? 'fechado' : valorFinal !== null ? 'previa' : ''}`}>
        <span>{fechado ? 'Fechamento' : valorFinal !== null ? 'Fechamento (prévia)' : 'Fechamento'}</span>
        <strong>{valorFinal === null ? '—' : formatarMoeda(valorFinal)}</strong>
      </div>
    </div>
  )
}

function Retiradas({ resumo, salvando, acao, data }: {
  resumo: ResumoCaixa
  salvando: boolean
  acao: (f: () => Promise<unknown>) => Promise<boolean>
  data: string
}) {
  const [valor, setValor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [origem, setOrigem] = useState<OrigemCaixa>('caixa')
  const [transferencia, setTransferencia] = useState(false)
  const [erro, setErro] = useState('')

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!valor || Number.isNaN(v) || v <= 0) return setErro('Informe o valor da retirada.')
    setErro('')
    if (await acao(() => repo.criarRetirada({ data, valor: v, descricao: descricao.trim() || null, origem, transferencia }))) {
      setValor('')
      setDescricao('')
      setTransferencia(false)
    }
  }

  return (
    <div className="cartao caixa-bloco caixa-retiradas">
      <span className="cartao-rotulo">Retiradas e transferências</span>
      {resumo.retiradas.length > 0 ? (
        <ul className="lista-retiradas">
          {resumo.retiradas.map((r) => (
            <li key={r.id}>
              <span className={`badge origem-${r.origem}`}>
                {ICONE[r.origem]} {NOME_SALDO[r.origem]}
                {r.transferencia && ` → ${NOME_SALDO[OUTRO[r.origem]]}`}
              </span>
              <span className="texto">{r.descricao || (r.transferencia ? 'Transferência' : 'Retirada')}</span>
              <strong>{formatarMoeda(r.valor)}</strong>
              <button
                className="btn pequeno perigo"
                aria-label="Excluir retirada"
                title="Excluir"
                disabled={salvando}
                onClick={() =>
                  confirm(`Excluir ${r.transferencia ? 'a transferência' : 'a retirada'} de ${formatarMoeda(r.valor)}${r.descricao ? ` (${r.descricao})` : ''}?`) &&
                  acao(() => repo.removerRetirada(r.id))
                }
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <span className="sub">Nenhuma retirada neste dia.</span>
      )}
      <form className="form-retirada" onSubmit={enviar}>
        <div className="chips" role="radiogroup" aria-label="Retirar de">
          <span className="rotulo-chips">Retirar de:</span>
          {(['caixa', 'conta'] as OrigemCaixa[]).map((o) => (
            <button key={o} type="button" role="radio" aria-checked={origem === o} className={`chip ${origem === o ? 'ativo' : ''}`} onClick={() => setOrigem(o)}>
              {ICONE[o]} {NOME_SALDO[o]}
            </button>
          ))}
        </div>
        <div className="caixa-campo nova-retirada">
          <input inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(mascaraValor(e.target.value))} aria-label="Valor da retirada (R$)" />
          <input placeholder="Motivo (opcional)" value={descricao} onChange={(e) => setDescricao(e.target.value)} aria-label="Motivo da retirada" />
          <button className="btn pequeno" disabled={salvando}>
            {transferencia ? '+ Transferência' : '+ Retirada'}
          </button>
        </div>
        <label className="check">
          <input type="checkbox" checked={transferencia} onChange={(e) => setTransferencia(e.target.checked)} />
          É transferência {origem === 'caixa' ? 'do caixa para a conta' : 'da conta para o caixa'}
        </label>
        {erro && <span className="erro-campo">{erro}</span>}
      </form>
    </div>
  )
}

const CAMPOS_VENDA = [
  ['dinheiro', 'Vendas no dinheiro', 'caixa'],
  ['maquina', 'Vendas na máquina', 'conta'],
  ['pixDireto', 'Pix direto', 'conta'],
  ['pixMaquina', 'Pix na máquina', 'conta'],
] as const

function Fechamento({ resumo, salvando, salvar, aoDigitar }: {
  resumo: ResumoCaixa
  salvando: boolean
  salvar: (c: CamposDia) => Promise<boolean>
  aoDigitar: (v: Vendas) => void
}) {
  const [editando, setEditando] = useState(false)
  // Reaberto: os valores já informados continuam nos campos
  const preencher = resumo.fechado || Object.values(resumo.vendas).some((v) => v > 0)
  const [textos, setTextos] = useState(() => ({
    dinheiro: preencher ? paraTexto(resumo.vendas.dinheiro) : '',
    maquina: preencher ? paraTexto(resumo.vendas.maquina) : '',
    pixDireto: preencher ? paraTexto(resumo.vendas.pixDireto) : '',
    pixMaquina: preencher ? paraTexto(resumo.vendas.pixMaquina) : '',
  }))
  const [erro, setErro] = useState('')
  const valor = (t: string) => (t.trim() ? parseValor(t) : 0)
  const vendasDe = (t: typeof textos): Vendas => ({ dinheiro: valor(t.dinheiro), maquina: valor(t.maquina), pixDireto: valor(t.pixDireto), pixMaquina: valor(t.pixMaquina) })
  const vendas = vendasDe(textos)
  const invalido = Object.values(vendas).some((v) => Number.isNaN(v))
  const faltaInicial = resumo.caixa.inicial === null || resumo.conta.inicial === null
  const formAberto = !resumo.fechado || editando

  function digitar(id: keyof typeof textos, texto: string) {
    const novos = { ...textos, [id]: mascaraValor(texto) }
    setTextos(novos)
    const v = vendasDe(novos)
    if (!Object.values(v).some((x) => Number.isNaN(x))) aoDigitar(v)
  }

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (faltaInicial) return setErro('Informe os valores iniciais do caixa e da conta antes de fechar.')
    if (invalido) return setErro('Confira os valores informados.')
    if (!Object.values(textos).some((t) => t.trim()) && !confirm('Fechar sem nenhuma venda?')) return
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
      <span className="cartao-rotulo">Fechamento do dia</span>
      {formAberto ? (
        <form onSubmit={enviar} className="form-fechamento">
          <div className="caixa-vendas">
            {CAMPOS_VENDA.map(([id, rotulo, destino]) => (
              <label key={id} className={`venda-${destino}`}>
                <span>
                  {rotulo} <small>→ {NOME_SALDO[destino].toLowerCase()}</small>
                </span>
                <input inputMode="decimal" placeholder="0,00" value={textos[id]} onChange={(ev) => digitar(id, ev.target.value)} />
              </label>
            ))}
          </div>
          {faltaInicial && <span className="sub">Informe os valores iniciais do caixa e da conta para fechar o dia.</span>}
          <div className="caixa-campo">
            <button className="btn primario" disabled={salvando}>
              {resumo.fechado ? 'Salvar' : 'Fechar o dia'}
            </button>
            {editando && (
              <button type="button" className="btn" onClick={() => setEditando(false)}>
                Cancelar
              </button>
            )}
            {erro && !(erro.startsWith('Informe os valores iniciais') && !faltaInicial) && <span className="erro-campo">{erro}</span>}
          </div>
        </form>
      ) : (
        <>
          <div className="caixa-vendas fechado">
            {CAMPOS_VENDA.map(([id, rotulo, destino]) => (
              <div key={id} className={`venda-${destino}`}>
                <span className="cartao-rotulo">
                  {rotulo} → {NOME_SALDO[destino].toLowerCase()}
                </span>
                <span>{formatarMoeda(resumo.vendas[id])}</span>
              </div>
            ))}
          </div>
          <span className="sub">
            dia fechado ·{' '}
            <button className="btn link" onClick={() => setEditando(true)}>
              Alterar valores
            </button>
            {' · '}
            <button
              className="btn link perigo"
              disabled={salvando}
              onClick={() => confirm('Reabrir este dia? Os fechamentos deixam de valer até fechar de novo.') && salvar({ fechadoEm: null })}
            >
              Reabrir
            </button>
          </span>
        </>
      )}
    </div>
  )
}

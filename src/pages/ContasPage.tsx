import { useMemo, useState, type FormEvent } from 'react'
import { RelatorioContas } from './RelatorioContas'
import type { Conta } from '../types'
import type { Dados } from '../data/useDados'
import { repo } from '../data'
import { Modal } from '../components/Modal'
import { CategoriaSelect } from '../components/CategoriaSelect'
import {
  deslocarMes,
  formatarData,
  formatarMoeda,
  hojeISO,
  mascaraValor,
  mesAtual,
  nomeDoMes,
  parseValor,
} from '../utils/format'
import { DIAS_ALERTA, rotuloStatus, statusDaConta, type StatusConta } from '../utils/status'

type FiltroStatus = 'todas' | StatusConta | 'pendentes'

const FILTROS: { id: FiltroStatus; rotulo: string }[] = [
  { id: 'todas', rotulo: 'Todas' },
  { id: 'pendentes', rotulo: 'A pagar' },
  { id: 'proxima', rotulo: `Vencendo (${DIAS_ALERTA} dias)` },
  { id: 'atrasada', rotulo: 'Atrasadas' },
  { id: 'paga', rotulo: 'Pagas' },
]

export function ContasPage({ dados }: { dados: Dados }) {
  const { contas, fornecedores, categorias, recarregar } = dados
  const [mes, setMes] = useState(mesAtual())
  const [filtro, setFiltro] = useState<FiltroStatus>('todas')
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [editando, setEditando] = useState<Conta | null>(null)
  const [modalAberto, setModalAberto] = useState(false)
  const [pagando, setPagando] = useState<Conta | null>(null)
  const [relatorio, setRelatorio] = useState(false)
  const hoje = hojeISO()

  const fornecedorPorId = useMemo(() => new Map(fornecedores.map((f) => [f.id, f])), [fornecedores])
  const categoriaPorId = useMemo(() => new Map(categorias.map((c) => [c.id, c.nome])), [categorias])

  // Contas do mês (e da categoria escolhida); os cartões, a lista e o relatório seguem esse filtro
  const contasDoMes = useMemo(
    () =>
      contas.filter(
        (c) =>
          c.vencimento.startsWith(mes) &&
          (!filtroCategoria || fornecedorPorId.get(c.fornecedorId)?.categoriaId === filtroCategoria),
      ),
    [contas, mes, filtroCategoria, fornecedorPorId],
  )

  const resumo = useMemo(() => {
    const r = { total: 0, pago: 0, pagoPadaria: 0, pagoOutros: 0, qtdPadaria: 0, qtdOutros: 0, aPagar: 0, atrasado: 0, proximo: 0, qtdAtrasadas: 0, qtdProximas: 0 }
    contasDoMes.forEach((c) => {
      const s = statusDaConta(c, hoje)
      r.total += c.valor
      if (s === 'paga') {
        r.pago += c.valor
        if (c.pagoPor) {
          r.pagoOutros += c.valor
          r.qtdOutros++
        } else {
          r.pagoPadaria += c.valor
          r.qtdPadaria++
        }
      }
      else r.aPagar += c.valor
      if (s === 'atrasada') {
        r.atrasado += c.valor
        r.qtdAtrasadas++
      }
      if (s === 'proxima') {
        r.proximo += c.valor
        r.qtdProximas++
      }
    })
    return r
  }, [contasDoMes, hoje])

  // Contas atrasadas de outros meses, para não passarem despercebidas
  const atrasadasForaDoMes = useMemo(
    () => contas.filter((c) => !c.vencimento.startsWith(mes) && statusDaConta(c, hoje) === 'atrasada'),
    [contas, mes, hoje],
  )

  const listadas = contasDoMes.filter((c) => {
    const s = statusDaConta(c, hoje)
    if (filtro === 'todas') return true
    if (filtro === 'pendentes') return s !== 'paga'
    return s === filtro
  })

  async function desfazerPagamento(c: Conta) {
    if (!confirm('Desfazer o pagamento desta conta?')) return
    await repo.atualizarConta(c.id, { pago: false, dataPagamento: null, pagoPor: null })
    await recarregar()
  }

  async function remover(c: Conta) {
    const nome = fornecedorPorId.get(c.fornecedorId)?.nome ?? 'conta'
    if (!confirm(`Excluir a conta de ${nome} (${formatarMoeda(c.valor)})?`)) return
    await repo.removerConta(c.id)
    await recarregar()
  }

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Contas</h1>
          <p className="sub">Controle de vencimentos e pagamentos</p>
        </div>
        <div className="botoes">
          <button className="btn" onClick={() => setRelatorio(true)}>
            🖨 Relatório do mês
          </button>
          <button
            className="btn primario"
            onClick={() => {
              setEditando(null)
              setModalAberto(true)
            }}
          >
            + Lançar conta
          </button>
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
        <input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} />
        {mes !== mesAtual() && (
          <button className="btn link" onClick={() => setMes(mesAtual())}>
            Voltar para o mês atual
          </button>
        )}
      </div>

      {atrasadasForaDoMes.length > 0 && (
        <div className="aviso atrasada">
          ⚠ Existem {atrasadasForaDoMes.length} conta(s) atrasada(s) em outros meses, somando{' '}
          {formatarMoeda(atrasadasForaDoMes.reduce((s, c) => s + c.valor, 0))}.{' '}
          <button className="btn link" onClick={() => setMes(atrasadasForaDoMes[0].vencimento.slice(0, 7))}>
            Ver a mais antiga
          </button>
        </div>
      )}

      <div className="cartoes">
        <Cartao rotulo="Total do mês" valor={resumo.total} />
        <Cartao rotulo="Pago pela padaria" valor={resumo.pagoPadaria} qtd={resumo.qtdPadaria} classe="paga destaque-pago" />
        <Cartao rotulo="Pago por outras pessoas" valor={resumo.pagoOutros} qtd={resumo.qtdOutros} classe="outros" />
        <Cartao rotulo="A pagar" valor={resumo.aPagar} />
        <Cartao rotulo={`Vencendo em ${DIAS_ALERTA} dias`} valor={resumo.proximo} qtd={resumo.qtdProximas} classe="proxima" />
        <Cartao rotulo="Atrasado" valor={resumo.atrasado} qtd={resumo.qtdAtrasadas} classe="atrasada" />
      </div>

      <div className="barra-contas">
        <div className="chips">
          {FILTROS.map((f) => (
            <button key={f.id} className={`chip ${filtro === f.id ? 'ativo' : ''}`} onClick={() => setFiltro(f.id)}>
              {f.rotulo}
            </button>
          ))}
        </div>
        <select
          className={`filtro-categoria ${filtroCategoria ? 'ativo' : ''}`}
          value={filtroCategoria}
          onChange={(e) => setFiltroCategoria(e.target.value)}
          aria-label="Filtrar por categoria do credor"
        >
          <option value="">Todas as categorias</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </div>

      {listadas.length === 0 ? (
        <div className="vazio">
          Nenhuma conta {filtro === 'todas' && !filtroCategoria ? 'lançada' : 'encontrada'} para {nomeDoMes(mes)}
          {filtroCategoria ? ` na categoria ${categoriaPorId.get(filtroCategoria)}` : ''}.
        </div>
      ) : (
        <table className="tabela">
          <thead>
            <tr>
              <th>Vencimento</th>
              <th>Credor</th>
              <th>Descrição</th>
              <th className="num">Valor</th>
              <th>Situação</th>
              <th className="acoes"></th>
            </tr>
          </thead>
          <tbody>
            {listadas.map((c) => {
              const status = statusDaConta(c, hoje)
              const forn = fornecedorPorId.get(c.fornecedorId)
              return (
                <tr key={c.id} className={`linha-${status}`}>
                  <td>{formatarData(c.vencimento)}</td>
                  <td>
                    {forn?.nome ?? '—'}
                    {forn && <div className="sub">{categoriaPorId.get(forn.categoriaId)}</div>}
                  </td>
                  <td>{c.descricao || <span className="sub">—</span>}</td>
                  <td className="num">{formatarMoeda(c.valor)}</td>
                  <td>
                    <span className={`badge ${status}`}>{rotuloStatus(c, hoje)}</span>
                    {c.pago && c.dataPagamento && <div className="sub">em {formatarData(c.dataPagamento)}</div>}
                    {c.pago && c.pagoPor && <div className="sub pago-por">por {c.pagoPor}</div>}
                  </td>
                  <td className="acoes">
                    <button
                      className={`btn pequeno ${c.pago ? '' : 'sucesso'}`}
                      onClick={() => (c.pago ? desfazerPagamento(c) : setPagando(c))}
                    >
                      {c.pago ? 'Desfazer' : 'Marcar paga'}
                    </button>
                    <button
                      className="btn pequeno"
                      onClick={() => {
                        setEditando(c)
                        setModalAberto(true)
                      }}
                    >
                      Editar
                    </button>
                    <button className="btn pequeno perigo" onClick={() => remover(c)}>
                      Excluir
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <Modal titulo="Registrar pagamento" aberto={!!pagando} onFechar={() => setPagando(null)}>
        {pagando && (
          <PagamentoForm
            key={pagando.id}
            conta={pagando}
            fornecedor={fornecedorPorId.get(pagando.fornecedorId)?.nome ?? '—'}
            onSalvo={async () => {
              await recarregar()
              setPagando(null)
            }}
          />
        )}
      </Modal>

      {relatorio && (
        <RelatorioContas
          mes={mes}
          contas={contasDoMes}
          categoria={filtroCategoria ? categoriaPorId.get(filtroCategoria) : undefined}
          fornecedores={fornecedores}
          categorias={categorias}
          onFechar={() => setRelatorio(false)}
        />
      )}

      <Modal titulo={editando ? 'Editar conta' : 'Lançar conta'} aberto={modalAberto} onFechar={() => setModalAberto(false)}>
        <ContaForm
          key={editando?.id ?? 'nova'}
          dados={dados}
          conta={editando}
          onSalvo={(c) => {
            setModalAberto(false)
            setMes(c.vencimento.slice(0, 7))
          }}
        />
      </Modal>
    </section>
  )
}

function Cartao({ rotulo, valor, qtd, classe = '' }: { rotulo: string; valor: number; qtd?: number; classe?: string }) {
  return (
    <div className={`cartao ${classe}`}>
      <span className="cartao-rotulo">{rotulo}</span>
      <strong>{formatarMoeda(valor)}</strong>
      {qtd !== undefined && <span className="sub">{qtd} conta(s)</span>}
    </div>
  )
}

function PagamentoForm({ conta, fornecedor, onSalvo }: { conta: Conta; fornecedor: string; onSalvo: () => void }) {
  const [data, setData] = useState(hojeISO())
  const [outraPessoa, setOutraPessoa] = useState(false)
  const [responsavel, setResponsavel] = useState('')
  const [erro, setErro] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (!data) return setErro('Informe a data do pagamento.')
    if (outraPessoa && !responsavel.trim()) return setErro('Informe quem foi o responsável pelo pagamento.')
    await repo.atualizarConta(conta.id, {
      pago: true,
      dataPagamento: data,
      pagoPor: outraPessoa ? responsavel.trim() : null,
    })
    onSalvo()
  }

  return (
    <form className="form" onSubmit={salvar}>
      <div className="resumo-conta">
        <strong>{fornecedor}</strong>
        <span>
          {formatarMoeda(conta.valor)} · vencimento {formatarData(conta.vencimento)}
        </span>
        {conta.descricao && <span className="sub">{conta.descricao}</span>}
      </div>
      <label>
        Data do pagamento
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} autoFocus />
      </label>
      <label className="check">
        <input type="checkbox" checked={outraPessoa} onChange={(e) => setOutraPessoa(e.target.checked)} />
        Conta paga por outra pessoa
      </label>
      {outraPessoa && (
        <label>
          Responsável pelo pagamento
          <input value={responsavel} onChange={(e) => setResponsavel(e.target.value)} placeholder="Nome de quem pagou" autoFocus />
        </label>
      )}
      {erro && <p className="erro">{erro}</p>}
      <footer className="form-rodape">
        <button type="submit" className="btn primario">
          Confirmar pagamento
        </button>
      </footer>
    </form>
  )
}

const NOVO_FORNECEDOR = '__novo__'

function ContaForm({ dados, conta, onSalvo }: { dados: Dados; conta: Conta | null; onSalvo: (c: Conta) => void }) {
  const [vencimento, setVencimento] = useState(conta?.vencimento ?? hojeISO())
  const [valor, setValor] = useState(conta ? mascaraValor(conta.valor.toFixed(2)) : '')
  const [fornecedorId, setFornecedorId] = useState(conta?.fornecedorId ?? '')
  const [descricao, setDescricao] = useState(conta?.descricao ?? '')
  const [erro, setErro] = useState('')

  // Cadastro rápido de credor dentro do lançamento
  const [novoForn, setNovoForn] = useState(false)
  const [nomeForn, setNomeForn] = useState('')
  const [categoriaForn, setCategoriaForn] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    const v = parseValor(valor)
    if (!vencimento) return setErro('Informe a data de vencimento.')
    if (!Number.isFinite(v) || v <= 0) return setErro('Informe um valor maior que zero.')

    let fid = fornecedorId
    if (novoForn) {
      if (!nomeForn.trim() || !categoriaForn) return setErro('Informe nome e categoria do novo credor.')
      fid = (await repo.criarFornecedor({ nome: nomeForn, categoriaId: categoriaForn })).id
    }
    if (!fid) return setErro('Selecione o credor.')

    const payload = { vencimento, valor: v, fornecedorId: fid, descricao: descricao.trim() || undefined }
    const salvo = conta ? await repo.atualizarConta(conta.id, payload) : await repo.criarConta(payload)
    await dados.recarregar()
    onSalvo(salvo)
  }

  return (
    <form className="form" onSubmit={salvar}>
      <div className="grade-2">
        <label>
          Vencimento
          <input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} required />
        </label>
        <label>
          Valor (R$)
          <input
            inputMode="decimal"
            placeholder="0,00"
            value={valor}
            onChange={(e) => setValor(mascaraValor(e.target.value))}
            autoFocus
            required
          />
        </label>
      </div>

      <label>
        Credor
        {novoForn ? (
          <div className="sub-form">
            <input placeholder="Nome do novo credor" value={nomeForn} onChange={(e) => setNomeForn(e.target.value)} />
            <CategoriaSelect
              categorias={dados.categorias}
              valor={categoriaForn}
              onChange={setCategoriaForn}
              onCategoriaCriada={dados.recarregar}
            />
            <button type="button" className="btn link" onClick={() => setNovoForn(false)}>
              Escolher credor existente
            </button>
          </div>
        ) : (
          <select
            value={fornecedorId}
            onChange={(e) => (e.target.value === NOVO_FORNECEDOR ? setNovoForn(true) : setFornecedorId(e.target.value))}
          >
            <option value="" disabled>
              Selecione o credor
            </option>
            {dados.fornecedores.map((f) => (
              <option key={f.id} value={f.id}>
                {f.nome}
              </option>
            ))}
            <option value={NOVO_FORNECEDOR}>+ Cadastrar novo credor…</option>
          </select>
        )}
      </label>

      <label>
        Descrição <span className="sub">(opcional)</span>
        <input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Ex.: NF 1234, boleto 2/3" />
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

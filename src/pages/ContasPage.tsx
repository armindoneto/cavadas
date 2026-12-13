import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { RelatorioContas } from './RelatorioContas'
import { ContaForm } from './ContaForm'
import type { Conta } from '../types'
import type { Dados } from '../data/useDados'
import { repo } from '../data'
import { Modal } from '../components/Modal'
import {
  deslocarMes,
  formatarData,
  formatarMoeda,
  hojeISO,
  mesAtual,
  nomeDoMes,
} from '../utils/format'
import { nomeMesCurto } from '../utils/recorrencia'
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
  const [excluindo, setExcluindo] = useState<Conta | null>(null)
  const hoje = hojeISO()

  // Cria as contas mensais do mês aberto, se ainda não existirem
  const { garantirContasMensais } = dados
  useEffect(() => {
    garantirContasMensais([mes]).catch(() => {})
  }, [mes, garantirContasMensais])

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

  async function excluir(c: Conta, seguintes = false) {
    try {
      if (seguintes && c.parcelamentoId && c.parcela) await repo.removerParcelasDesde(c.parcelamentoId, c.parcela)
      else await repo.removerConta(c.id)
    } finally {
      setExcluindo(null)
      await recarregar()
    }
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
        <table className="tabela cartoes-celular">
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
                  <td data-rotulo="Vencimento">{formatarData(c.vencimento)}</td>
                  <td className="cartao-titulo">
                    {forn?.nome ?? '—'}
                    {forn && <div className="sub">{categoriaPorId.get(forn.categoriaId)}</div>}
                  </td>
                  <td data-rotulo="Descrição">
                    {c.descricao || (!c.recorrenciaId && !c.parcela && <span className="sub">—</span>)}
                    <div className="marcas-conta">
                      {c.recorrenciaId && <span className="marca-conta mensal" title="Conta mensal">🔁 Mensal</span>}
                      {c.parcela && (
                        <span className="marca-conta parcela">
                          Parcela {c.parcela}/{c.totalParcelas}
                        </span>
                      )}
                      {c.aConfirmar && !c.pago && (
                        <span className="marca-conta confirmar" title="Valor e/ou vencimento estimados: edite para confirmar">
                          A confirmar
                        </span>
                      )}
                    </div>
                  </td>
                  <td data-rotulo="Valor" className="num">{formatarMoeda(c.valor)}</td>
                  <td data-rotulo="Situação">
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
                    <button className="btn pequeno perigo" onClick={() => setExcluindo(c)}>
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
          mes={mes}
          onSalvo={(novoMes) => {
            setModalAberto(false)
            setMes(novoMes)
          }}
        />
      </Modal>

      <Modal titulo="Excluir conta" aberto={!!excluindo} onFechar={() => setExcluindo(null)}>
        {excluindo && (
          <div className="form">
            <p>
              Excluir a conta de <strong>{fornecedorPorId.get(excluindo.fornecedorId)?.nome ?? '—'}</strong> de{' '}
              {formatarMoeda(excluindo.valor)}, com vencimento em {formatarData(excluindo.vencimento)}?
            </p>
            {excluindo.recorrenciaId && (
              <p className="nota-form">
                🔁 É uma conta mensal: só a de {nomeMesCurto(excluindo.competencia!)} será excluída e ela não será recriada. Os outros
                meses continuam. Para encerrar de vez, use <strong>Contas mensais</strong>.
              </p>
            )}
            <footer className="form-rodape botoes">
              <button className="btn" onClick={() => setExcluindo(null)}>
                Cancelar
              </button>
              {excluindo.parcela && excluindo.parcela < (excluindo.totalParcelas ?? 0) ? (
                <>
                  <button className="btn perigo" onClick={() => excluir(excluindo)}>
                    Só esta parcela ({excluindo.parcela}/{excluindo.totalParcelas})
                  </button>
                  <button className="btn perigo" onClick={() => excluir(excluindo, true)}>
                    Esta e as seguintes não pagas
                  </button>
                </>
              ) : (
                <button className="btn perigo" onClick={() => excluir(excluindo)}>
                  Excluir
                </button>
              )}
            </footer>
          </div>
        )}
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

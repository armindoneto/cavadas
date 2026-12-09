import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import type { Categoria, Conta, Fornecedor } from '../types'
import { formatarData, formatarMoeda, hojeISO, nomeDoMes } from '../utils/format'
import { statusDaConta, type StatusConta } from '../utils/status'

interface Props {
  mes: string
  contas: Conta[]
  /** Nome da categoria, quando o relatório foi filtrado por uma */
  categoria?: string
  fornecedores: Fornecedor[]
  categorias: Categoria[]
  onFechar: () => void
}

const ROTULO: Record<StatusConta, string> = {
  paga: 'Paga',
  atrasada: 'Atrasada',
  proxima: 'A vencer',
  aberta: 'A vencer',
}

/** Relatório de contas do mês em formato A4, pronto para imprimir ou salvar em PDF. */
export function RelatorioContas({ mes, contas, categoria, fornecedores, categorias, onFechar }: Props) {
  const hoje = hojeISO()
  const forn = new Map(fornecedores.map((f) => [f.id, f]))
  const cat = new Map(categorias.map((c) => [c.id, c.nome]))
  const lista = [...contas].sort((a, b) => a.vencimento.localeCompare(b.vencimento))

  const soma = (f: (c: Conta) => boolean) => lista.filter(f).reduce((s, c) => s + c.valor, 0)
  const conta = (f: (c: Conta) => boolean) => lista.filter(f).length
  const pelaPadaria = (c: Conta) => c.pago && !c.pagoPor
  const porOutros = (c: Conta) => c.pago && !!c.pagoPor
  const atrasadas = (c: Conta) => statusDaConta(c, hoje) === 'atrasada'
  const aVencer = (c: Conta) => !c.pago && !atrasadas(c)
  const porTerceiros = lista.filter((c) => c.pago && c.pagoPor)

  useEffect(() => {
    const titulo = document.title
    document.title = `Relatório de contas - ${nomeDoMes(mes)}${categoria ? ` - ${categoria}` : ''}`
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', onKey)
    document.body.classList.add('imprimindo-relatorio')
    return () => {
      document.title = titulo
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('imprimindo-relatorio')
    }
  }, [mes, categoria, onFechar])

  return createPortal(
    <div className="relatorio-overlay">
      <div className="relatorio-barra">
        <span>
          Relatório de contas · {nomeDoMes(mes)}
          {categoria ? ` · ${categoria}` : ''}
        </span>
        <div className="botoes">
          <button className="btn primario" onClick={() => window.print()}>
            🖨 Imprimir / Salvar PDF
          </button>
          <button className="btn" onClick={onFechar}>
            Fechar
          </button>
        </div>
      </div>

      <article className="folha-a4">
        <header className="rel-cabecalho">
          <img src="/logo.png" alt="Cavadas Padaria" />
          <div>
            <h1>Relatório de contas</h1>
            <p>{nomeDoMes(mes)}</p>
            {categoria && <p className="rel-categoria">Categoria: {categoria}</p>}
          </div>
        </header>

        <section className="rel-resumo">
          <div>
            <span>Total do mês</span>
            <strong>{formatarMoeda(soma(() => true))}</strong>
            <small>{lista.length} conta(s)</small>
          </div>
          <div className="destaque">
            <span>Pago pela padaria</span>
            <strong>{formatarMoeda(soma(pelaPadaria))}</strong>
            <small>{conta(pelaPadaria)} conta(s)</small>
          </div>
          <div>
            <span>Pago por outras pessoas</span>
            <strong>{formatarMoeda(soma(porOutros))}</strong>
            <small>{conta(porOutros)} conta(s)</small>
          </div>
          <div>
            <span>A vencer</span>
            <strong>{formatarMoeda(soma(aVencer))}</strong>
            <small>{conta(aVencer)} conta(s)</small>
          </div>
          <div className={conta(atrasadas) ? 'alerta' : ''}>
            <span>Atrasado</span>
            <strong>{formatarMoeda(soma(atrasadas))}</strong>
            <small>{conta(atrasadas)} conta(s)</small>
          </div>
        </section>

        {lista.length === 0 ? (
          <p className="rel-vazio">Nenhuma conta com vencimento neste mês.</p>
        ) : (
          <table className="rel-tabela">
            <thead>
              <tr>
                <th>Vencimento</th>
                <th>Credor</th>
                <th>Descrição</th>
                <th className="num">Valor</th>
                <th>Situação</th>
                <th>Pagamento</th>
                <th>Pago por</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((c) => {
                const s = statusDaConta(c, hoje)
                const f = forn.get(c.fornecedorId)
                return (
                  <tr key={c.id}>
                    <td>{formatarData(c.vencimento)}</td>
                    <td>
                      {f?.nome ?? '—'}
                      {f && <small>{cat.get(f.categoriaId)}</small>}
                    </td>
                    <td>
                      {c.descricao || (!c.parcela && !c.recorrenciaId ? '—' : '')}
                      {(c.parcela || c.recorrenciaId || (c.aConfirmar && !c.pago)) && (
                        <small>
                          {[
                            c.parcela && `Parcela ${c.parcela}/${c.totalParcelas}`,
                            c.recorrenciaId && 'Mensal',
                            c.aConfirmar && !c.pago && 'valor estimado',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      )}
                    </td>
                    <td className="num">{formatarMoeda(c.valor)}</td>
                    <td>
                      <span className={`rel-status ${s === 'proxima' ? 'aberta' : s}`}>{ROTULO[s]}</span>
                    </td>
                    <td>
                      {c.pago && c.dataPagamento ? (
                        <span
                          className={c.dataPagamento > c.vencimento ? 'rel-pago-atraso' : ''}
                          title={c.dataPagamento > c.vencimento ? 'Pago após o vencimento' : undefined}
                        >
                          {formatarData(c.dataPagamento)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{c.pago ? c.pagoPor || 'Padaria' : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Total</td>
                <td className="num">{formatarMoeda(soma(() => true))}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        )}

        {porTerceiros.length > 0 && (
          <section className="rel-terceiros">
            <h2>Contas pagas por outras pessoas</h2>
            <ul>
              {porTerceiros.map((c) => (
                <li key={c.id}>
                  <strong>{c.pagoPor}</strong> pagou {formatarMoeda(c.valor)} de {forn.get(c.fornecedorId)?.nome ?? '—'}
                  {c.descricao ? ` (${c.descricao})` : ''} em {formatarData(c.dataPagamento!)}
                </li>
              ))}
            </ul>
            <p>
              Total pago por outras pessoas: <strong>{formatarMoeda(soma(porOutros))}</strong>
              {' · '}
              Total pago pela padaria: <strong>{formatarMoeda(soma(pelaPadaria))}</strong>
            </p>
          </section>
        )}

        {lista.some((c) => c.pago && c.dataPagamento && c.dataPagamento > c.vencimento) && (
          <p className="rel-legenda">
            <span className="rel-pago-atraso">Data em vermelho</span>: pagamento feito após o vencimento.
          </p>
        )}

        <footer className="rel-rodape">
          Emitido em {formatarData(hoje)} às{' '}
          {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · Cavadas Padaria
        </footer>
      </article>
    </div>,
    document.body,
  )
}

import { useEffect, useMemo, useState, type FormEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Encomenda } from '../../types'
import type { DadosControle } from '../../data/useControle'
import { repo } from '../../data'
import { Modal } from '../../components/Modal'
import { formatarData, formatarMoeda, hojeISO, mascaraValor, parseValor } from '../../utils/format'
import { nomeDiaSemana } from '../../utils/escala'
import { mascaraTelefone, pagamentoAtrasado, prazoEntrega, ROTULO_PRAZO } from '../../utils/encomendas'

type Filtro = 'a-entregar' | 'entregues' | 'todas'

interface Props {
  controle: DadosControle
  /** Sem senha: só visualização */
  somenteLeitura: boolean
}

export function EntregasPage({ controle, somenteLeitura }: Props) {
  const { encomendas, recarregar } = controle
  const [filtro, setFiltro] = useState<Filtro>('a-entregar')
  const [busca, setBusca] = useState('')
  const [editando, setEditando] = useState<Encomenda | null>(null)
  const [modalAberto, setModalAberto] = useState(false)
  const hoje = hojeISO()

  // Balão com a observação: ao passar o mouse na encomenda (computador) ou ao tocar no 📝 (celular)
  const [balao, setBalao] = useState<{ texto: string; x: number; y: number; abaixo: boolean; fixo: boolean } | null>(null)
  function mostrarObservacao(e: Encomenda, alvo: HTMLElement, fixo = false) {
    if (!e.observacao?.trim()) return
    const r = alvo.getBoundingClientRect()
    const abaixo = r.top < 150
    const x = Math.min(Math.max(r.left + Math.min(r.width, 360) / 2, 160), window.innerWidth - 160)
    setBalao({ texto: e.observacao, x, y: abaixo ? r.bottom + 8 : r.top - 8, abaixo, fixo })
  }
  useEffect(() => {
    if (!balao?.fixo) return
    const fechar = () => setBalao(null)
    document.addEventListener('pointerdown', fechar)
    window.addEventListener('scroll', fechar, true)
    return () => {
      document.removeEventListener('pointerdown', fechar)
      window.removeEventListener('scroll', fechar, true)
    }
  }, [balao?.fixo])

  const contagem = useMemo(() => {
    const c = { atrasada: 0, hoje: 0, amanha: 0, 'dois-dias': 0, pagamento: 0 }
    encomendas.forEach((e) => {
      const p = prazoEntrega(e, hoje)
      if (p in c) c[p as keyof typeof c]++
      if (pagamentoAtrasado(e, hoje)) c.pagamento++
    })
    return c
  }, [encomendas, hoje])

  const lista = useMemo(() => {
    const b = busca.trim().toLowerCase()
    return encomendas
      .filter((e) => (filtro === 'a-entregar' ? !e.entregue : filtro === 'entregues' ? e.entregue : true))
      .filter(
        (e) =>
          !b ||
          [e.produto, e.clienteNome, e.clienteTelefone ?? '', e.clienteEmail ?? ''].some((t) => t.toLowerCase().includes(b)),
      )
      .sort((a, b2) => {
        const ordem = (a.dataEntrega + (a.horaEntrega ?? '99')).localeCompare(b2.dataEntrega + (b2.horaEntrega ?? '99'))
        return filtro === 'entregues' ? -ordem : ordem // entregues: mais recentes primeiro
      })
  }, [encomendas, filtro, busca])

  const acao = async (f: () => Promise<unknown>) => {
    try {
      await f()
    } finally {
      await recarregar()
    }
  }

  async function excluir(e: Encomenda) {
    if (!confirm(`Excluir a encomenda de ${e.clienteNome} (${e.produto.split('\n')[0]})?`)) return
    await acao(() => repo.removerEncomenda(e.id))
  }

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Encomendas</h1>
          <p className="sub">
            {somenteLeitura ? 'Encomendas da padaria (somente visualização).' : 'Encomendas de produtos e prazos de entrega e pagamento.'}
          </p>
        </div>
        {!somenteLeitura && (
          <button
            className="btn primario"
            onClick={() => {
              setEditando(null)
              setModalAberto(true)
            }}
          >
            + Nova encomenda
          </button>
        )}
      </header>

      <div className="cartoes contadores-entregas">
        <Contador rotulo="Atrasadas" valor={contagem.atrasada} classe="entrega-atrasada" />
        <Contador rotulo="Entrega hoje" valor={contagem.hoje} classe="entrega-hoje" />
        <Contador rotulo="Amanhã" valor={contagem.amanha} classe="entrega-amanha" />
        <Contador rotulo="Em 2 dias" valor={contagem['dois-dias']} classe="entrega-dois-dias" />
        <Contador rotulo="Pagamento atrasado" valor={contagem.pagamento} classe="pagamento-atrasado" />
      </div>

      <div className="barra-contas">
        <div className="chips">
          {(
            [
              ['a-entregar', 'A entregar'],
              ['entregues', 'Entregues'],
              ['todas', 'Todas'],
            ] as [Filtro, string][]
          ).map(([id, rotulo]) => (
            <button key={id} className={`chip ${filtro === id ? 'ativo' : ''}`} onClick={() => setFiltro(id)}>
              {rotulo}
            </button>
          ))}
        </div>
        <input className="busca-entregas" placeholder="Buscar por produto ou cliente…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      {lista.length === 0 ? (
        <div className="vazio">
          {encomendas.length === 0 ? 'Nenhuma encomenda registrada ainda.' : 'Nenhuma encomenda encontrada.'}
        </div>
      ) : (
        <table className="tabela cartoes-celular tabela-entregas">
          <thead>
            <tr>
              <th>Entrega</th>
              <th>Produto</th>
              <th>Cliente</th>
              <th className="num">Valor</th>
              <th>Pagamento</th>
              {!somenteLeitura && <th className="acoes"></th>}
            </tr>
          </thead>
          <tbody>
            {lista.map((e) => {
              const prazo = prazoEntrega(e, hoje)
              const pagAtrasado = pagamentoAtrasado(e, hoje)
              return (
                <tr
                  key={e.id}
                  className={`entrega-${prazo} ${e.observacao?.trim() ? 'com-observacao' : ''}`}
                  onMouseEnter={(ev) => mostrarObservacao(e, ev.currentTarget.querySelector('.produto-encomenda') ?? ev.currentTarget)}
                  onMouseLeave={() => setBalao((b) => (b?.fixo ? b : null))}
                >
                  <td data-rotulo="Entrega">
                    <strong>{formatarData(e.dataEntrega)}</strong>
                    <div className="sub">
                      {nomeDiaSemana(e.dataEntrega)}
                      {e.horaEntrega ? ` · ${e.horaEntrega}` : ''}
                    </div>
                    <span className={`badge prazo-${prazo}`}>{ROTULO_PRAZO[prazo]}</span>
                  </td>
                  <td className="cartao-titulo produto-encomenda">
                    {e.produto}
                    {e.observacao?.trim() && (
                      <button
                        type="button"
                        className="icone-observacao"
                        aria-label="Ver observação"
                        title=""
                        onPointerDown={(ev) => ev.stopPropagation()}
                        onClick={(ev: MouseEvent<HTMLButtonElement>) => {
                          ev.stopPropagation()
                          if (balao?.fixo) setBalao(null)
                          else mostrarObservacao(e, ev.currentTarget, true)
                        }}
                      >
                        📝
                      </button>
                    )}
                  </td>
                  <td data-rotulo="Cliente">
                    <strong>{e.clienteNome}</strong>
                    {e.clienteTelefone && (
                      <div>
                        <a href={`tel:${e.clienteTelefone.replace(/\D/g, '')}`}>📞 {e.clienteTelefone}</a>
                      </div>
                    )}
                    {e.clienteEmail && (
                      <div>
                        <a href={`mailto:${e.clienteEmail}`}>✉ {e.clienteEmail}</a>
                      </div>
                    )}
                  </td>
                  <td data-rotulo="Valor" className="num">
                    <strong>{formatarMoeda(e.valor)}</strong>
                  </td>
                  <td data-rotulo="Pagamento">
                    <div className="marcas-pagamento">
                      <span className={`badge ${e.sinalPago || e.pago ? 'paga' : 'aberta'}`}>{e.sinalPago || e.pago ? '✓ Sinal' : 'Sem sinal'}</span>
                      <span className={`badge ${e.pago ? 'paga' : pagAtrasado ? 'atrasada' : 'aberta'}`}>
                        {e.pago ? '✓ Pago' : pagAtrasado ? 'Pagamento atrasado' : 'Pagamento pendente'}
                      </span>
                    </div>
                    {!e.pago && e.prazoPagamento && <div className="sub">pagar até {formatarData(e.prazoPagamento)}</div>}
                  </td>
                  {!somenteLeitura && (
                    <td className="acoes">
                      <button
                        className={`btn pequeno ${e.entregue ? '' : 'sucesso'}`}
                        onClick={() =>
                          acao(() =>
                            repo.atualizarEncomenda(e.id, e.entregue ? { entregue: false, entregueEm: null } : { entregue: true, entregueEm: new Date().toISOString() }),
                          )
                        }
                      >
                        {e.entregue ? 'Desfazer entrega' : 'Marcar entregue'}
                      </button>
                      <button
                        className="btn pequeno"
                        onClick={() => {
                          setEditando(e)
                          setModalAberto(true)
                        }}
                      >
                        Editar
                      </button>
                      <button className="btn pequeno perigo" onClick={() => excluir(e)}>
                        Excluir
                      </button>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {balao &&
        createPortal(
          <div className={`balao-indisp balao-observacao ${balao.abaixo ? 'abaixo' : ''}`} style={{ left: balao.x, top: balao.y }} role="tooltip">
            <div className="balao-item">
              <strong>Observação</strong>
              <span>{balao.texto}</span>
            </div>
          </div>,
          document.body,
        )}

      <Modal titulo={editando ? 'Editar encomenda' : 'Nova encomenda'} aberto={modalAberto} onFechar={() => setModalAberto(false)}>
        <EncomendaForm
          key={editando?.id ?? 'nova'}
          encomenda={editando}
          onSalvo={async () => {
            await recarregar()
            setModalAberto(false)
          }}
        />
      </Modal>
    </section>
  )
}

function Contador({ rotulo, valor, classe }: { rotulo: string; valor: number; classe: string }) {
  return (
    <div className={`cartao contador-entrega ${valor ? classe : ''}`}>
      <span className="cartao-rotulo">{rotulo}</span>
      <strong>{valor}</strong>
    </div>
  )
}

function EncomendaForm({ encomenda, onSalvo }: { encomenda: Encomenda | null; onSalvo: () => void }) {
  const e = encomenda
  const [produto, setProduto] = useState(e?.produto ?? '')
  const [dataEntrega, setDataEntrega] = useState(e?.dataEntrega ?? hojeISO())
  const [horaEntrega, setHoraEntrega] = useState(e?.horaEntrega ?? '')
  const [valor, setValor] = useState(e ? mascaraValor(e.valor.toFixed(2)) : '')
  const [clienteNome, setClienteNome] = useState(e?.clienteNome ?? '')
  const [clienteTelefone, setClienteTelefone] = useState(e?.clienteTelefone ?? '')
  const [clienteEmail, setClienteEmail] = useState(e?.clienteEmail ?? '')
  const [sinalPago, setSinalPago] = useState(e?.sinalPago ?? false)
  const [pago, setPago] = useState(e?.pago ?? false)
  const [prazoPagamento, setPrazoPagamento] = useState(e?.prazoPagamento ?? '')
  const [observacao, setObservacao] = useState(e?.observacao ?? '')
  const [erro, setErro] = useState('')

  async function salvar(ev: FormEvent) {
    ev.preventDefault()
    if (!produto.trim()) return setErro('Informe o produto encomendado.')
    if (!dataEntrega) return setErro('Informe a data de entrega.')
    if (!clienteNome.trim()) return setErro('Informe o nome do cliente.')
    const v = valor ? parseValor(valor) : 0
    if (!Number.isFinite(v) || v < 0) return setErro('Informe um valor válido.')
    if (clienteEmail.trim() && !/^\S+@\S+\.\S+$/.test(clienteEmail.trim())) return setErro('O e-mail não parece válido.')
    const dados = {
      produto: produto.trim(),
      dataEntrega,
      horaEntrega: horaEntrega || null,
      valor: v,
      clienteNome: clienteNome.trim(),
      clienteTelefone: clienteTelefone.trim() || null,
      clienteEmail: clienteEmail.trim() || null,
      sinalPago,
      pago,
      prazoPagamento: prazoPagamento || null,
      observacao: observacao.trim() || null,
    }
    if (e) await repo.atualizarEncomenda(e.id, dados)
    else await repo.criarEncomenda(dados)
    onSalvo()
  }

  return (
    <form className="form" onSubmit={salvar}>
      <label>
        Produto encomendado
        <textarea
          className="campo-texto"
          rows={2}
          value={produto}
          onChange={(ev) => setProduto(ev.target.value)}
          placeholder="Ex.: Bolo de chocolate 2 kg, 50 pães de queijo"
          autoFocus
        />
      </label>
      <div className="grade-2">
        <label>
          Data de entrega
          <input type="date" value={dataEntrega} onChange={(ev) => setDataEntrega(ev.target.value)} />
        </label>
        <label>
          Horário (opcional)
          <input type="time" value={horaEntrega} onChange={(ev) => setHoraEntrega(ev.target.value)} />
        </label>
      </div>
      <label>
        Valor da encomenda (R$)
        <input inputMode="decimal" placeholder="0,00" value={valor} onChange={(ev) => setValor(mascaraValor(ev.target.value))} />
      </label>
      <p className="rotulo-campo secao-form">Cliente</p>
      <label>
        Nome
        <input value={clienteNome} onChange={(ev) => setClienteNome(ev.target.value)} placeholder="Nome do cliente" />
      </label>
      <div className="grade-2">
        <label>
          Telefone
          <input
            inputMode="tel"
            value={clienteTelefone}
            onChange={(ev) => setClienteTelefone(mascaraTelefone(ev.target.value))}
            placeholder="(00) 00000-0000"
          />
        </label>
        <label>
          E-mail
          <input type="email" inputMode="email" value={clienteEmail} onChange={(ev) => setClienteEmail(ev.target.value)} placeholder="cliente@email.com" />
        </label>
      </div>
      <p className="rotulo-campo secao-form">Pagamento</p>
      <label className="check">
        <input type="checkbox" checked={sinalPago} onChange={(ev) => setSinalPago(ev.target.checked)} />
        Sinal (pré-pagamento) recebido
      </label>
      <label className="check">
        <input type="checkbox" checked={pago} onChange={(ev) => setPago(ev.target.checked)} />
        Valor total pago
      </label>
      <label>
        Prazo para pagamento (opcional)
        <input type="date" value={prazoPagamento} onChange={(ev) => setPrazoPagamento(ev.target.value)} />
      </label>
      <label>
        Observação (opcional)
        <textarea
          className="campo-texto"
          rows={3}
          value={observacao}
          onChange={(ev) => setObservacao(ev.target.value)}
          placeholder="Ex.: sem lactose, retirar na loja, entregar na portaria"
        />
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

import { useMemo, useState, type FormEvent } from 'react'
import type { Recorrencia } from '../types'
import type { Dados } from '../data/useDados'
import { repo } from '../data'
import { Modal } from '../components/Modal'
import { CredorSelect } from '../components/CredorSelect'
import { formatarMoeda, mascaraValor, mesAtual, parseValor } from '../utils/format'
import { nomeMesCurto } from '../utils/recorrencia'
import { CamposMensal, ContaForm, recorrenciaDosCampos, validarMensal, type MensalCampos } from './ContaForm'

/** Página de contas que se repetem todo mês (modelos). */
export function ContasMensaisPage({ dados }: { dados: Dados }) {
  const { recorrencias, fornecedores, categorias, recarregar } = dados
  const [modal, setModal] = useState<{ tipo: 'nova' } | { tipo: 'editar' | 'encerrar'; r: Recorrencia } | null>(null)
  const hoje = mesAtual()
  const forn = useMemo(() => new Map(fornecedores.map((f) => [f.id, f])), [fornecedores])
  const cat = useMemo(() => new Map(categorias.map((c) => [c.id, c.nome])), [categorias])

  const situacao = (r: Recorrencia) => (r.fim && r.fim < hoje ? 'encerrada' : r.inicio > hoje ? 'futura' : 'ativa')
  const lista = [...recorrencias].sort(
    (a, b) =>
      Number(situacao(a) === 'encerrada') - Number(situacao(b) === 'encerrada') ||
      (forn.get(a.fornecedorId)?.nome ?? '').localeCompare(forn.get(b.fornecedorId)?.nome ?? '', 'pt-BR'),
  )
  const totalMes = recorrencias.filter((r) => situacao(r) === 'ativa').reduce((s, r) => s + r.valor, 0)

  async function excluir(r: Recorrencia) {
    const nome = forn.get(r.fornecedorId)?.nome ?? 'conta mensal'
    if (
      !confirm(
        `Excluir a conta mensal de ${nome}?\n\nAs contas já pagas continuam no histórico. As não pagas a partir de ${nomeMesCurto(hoje)} serão removidas.`,
      )
    )
      return
    try {
      await repo.removerRecorrencia(r.id, hoje)
    } finally {
      await recarregar()
    }
  }

  return (
    <section>
      <header className="pagina-topo">
        <div>
          <h1>Contas mensais</h1>
          <p className="sub">
            Contas que se repetem todo mês. A conta de cada mês é criada automaticamente.
            {totalMes > 0 && ` Total das ativas: ${formatarMoeda(totalMes)} por mês (valores variáveis são aproximados).`}
          </p>
        </div>
        <button className="btn primario" onClick={() => setModal({ tipo: 'nova' })}>
          + Nova conta mensal
        </button>
      </header>

      {lista.length === 0 ? (
        <div className="vazio">
          Nenhuma conta mensal ainda. Use <strong>+ Nova conta mensal</strong> ou escolha <strong>Todo mês</strong> ao lançar uma conta.
        </div>
      ) : (
        <table className="tabela cartoes-celular">
          <thead>
            <tr>
              <th>Credor</th>
              <th>Descrição</th>
              <th className="num">Valor</th>
              <th>Vencimento</th>
              <th>Período</th>
              <th>Situação</th>
              <th className="acoes"></th>
            </tr>
          </thead>
          <tbody>
            {lista.map((r) => {
              const f = forn.get(r.fornecedorId)
              const sit = situacao(r)
              return (
                <tr key={r.id} className={sit === 'encerrada' ? 'linha-inativa' : ''}>
                  <td className="cartao-titulo">
                    {f?.nome ?? '—'}
                    {f && <div className="sub">{cat.get(f.categoriaId)}</div>}
                  </td>
                  <td data-rotulo="Descrição">{r.descricao || <span className="sub">—</span>}</td>
                  <td data-rotulo="Valor" className="num">
                    {r.valorVariavel && <span className="sub">~ </span>}
                    {formatarMoeda(r.valor)}
                    {r.valorVariavel && <div className="sub">varia</div>}
                  </td>
                  <td data-rotulo="Vencimento">
                    {r.vencimentoVariavel ? '~ ' : ''}dia {r.diaVencimento}
                    {r.vencimentoVariavel && <div className="sub">varia</div>}
                  </td>
                  <td data-rotulo="Período">
                    {r.fim ? `${nomeMesCurto(r.inicio)} a ${nomeMesCurto(r.fim)}` : `desde ${nomeMesCurto(r.inicio)}`}
                  </td>
                  <td data-rotulo="Situação">
                    <span className={`badge ${sit === 'ativa' ? 'paga' : sit === 'futura' ? 'proxima' : 'aberta'}`}>
                      {sit === 'ativa' ? 'Ativa' : sit === 'futura' ? 'Começa depois' : 'Encerrada'}
                    </span>
                  </td>
                  <td className="acoes">
                    <button className="btn pequeno" onClick={() => setModal({ tipo: 'editar', r })}>
                      Editar
                    </button>
                    {sit !== 'encerrada' && (
                      <button className="btn pequeno" onClick={() => setModal({ tipo: 'encerrar', r })}>
                        Encerrar
                      </button>
                    )}
                    <button className="btn pequeno perigo" onClick={() => excluir(r)}>
                      Excluir
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      <Modal titulo="Nova conta mensal" aberto={modal?.tipo === 'nova'} onFechar={() => setModal(null)}>
        {modal?.tipo === 'nova' && <ContaForm dados={dados} conta={null} mes={hoje} tipoInicial="mensal" onSalvo={() => setModal(null)} />}
      </Modal>
      <Modal titulo="Editar conta mensal" aberto={modal?.tipo === 'editar'} onFechar={() => setModal(null)}>
        {modal?.tipo === 'editar' && <EditarForm key={modal.r.id} dados={dados} r={modal.r} onSalvo={() => setModal(null)} />}
      </Modal>
      <Modal titulo="Encerrar conta mensal" aberto={modal?.tipo === 'encerrar'} onFechar={() => setModal(null)}>
        {modal?.tipo === 'encerrar' && <EncerrarForm key={modal.r.id} dados={dados} r={modal.r} onSalvo={() => setModal(null)} />}
      </Modal>
    </section>
  )
}

function EditarForm({ dados, r, onSalvo }: { dados: Dados; r: Recorrencia; onSalvo: () => void }) {
  const [fornecedorId, setFornecedorId] = useState(r.fornecedorId)
  const [descricao, setDescricao] = useState(r.descricao ?? '')
  const [valor, setValor] = useState(mascaraValor(r.valor.toFixed(2)))
  const [campos, setCampos] = useState<MensalCampos>({
    valorVariavel: r.valorVariavel,
    diaVencimento: r.diaVencimento,
    vencimentoVariavel: r.vencimentoVariavel,
    inicio: r.inicio,
    temFim: !!r.fim,
    fim: r.fim ?? r.inicio,
  })
  const [aplicar, setAplicar] = useState(true)
  const [erro, setErro] = useState('')
  const hoje = mesAtual()

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!fornecedorId) return setErro('Selecione o credor.')
    if (!Number.isFinite(v) || v <= 0) return setErro('Informe um valor maior que zero.')
    const problema = validarMensal(campos)
    if (problema) return setErro(problema)
    try {
      await repo.atualizarRecorrencia(r.id, recorrenciaDosCampos(campos, fornecedorId, descricao.trim() || undefined, v), aplicar ? hoje : undefined)
      await dados.garantirContasMensais([hoje])
    } finally {
      await dados.recarregar()
    }
    onSalvo()
  }

  return (
    <form className="form" onSubmit={salvar}>
      <label>
        Credor
        <CredorSelect dados={dados} valor={fornecedorId} onChange={setFornecedorId} />
      </label>
      <CamposMensal valor={valor} setValor={setValor} campos={campos} setCampos={setCampos} />
      <label>
        Descrição <span className="sub">(opcional)</span>
        <input value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={aplicar} onChange={(e) => setAplicar(e.target.checked)} />
        Atualizar também as contas já criadas a partir de {nomeMesCurto(hoje)} que ainda não foram pagas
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

function EncerrarForm({ dados, r, onSalvo }: { dados: Dados; r: Recorrencia; onSalvo: () => void }) {
  const [fim, setFim] = useState(r.fim && r.fim < mesAtual() ? r.fim : mesAtual() < r.inicio ? r.inicio : mesAtual())
  async function salvar(e: FormEvent) {
    e.preventDefault()
    if (fim < r.inicio) return alert('O último mês não pode ser antes do início.')
    try {
      await repo.atualizarRecorrencia(r.id, { fim })
    } finally {
      await dados.recarregar()
    }
    onSalvo()
  }
  return (
    <form className="form" onSubmit={salvar}>
      <label>
        Último mês com esta conta
        <input type="month" value={fim} min={r.inicio} onChange={(e) => setFim(e.target.value)} />
      </label>
      <p className="nota-form">Contas não pagas depois de {nomeMesCurto(fim)} serão removidas. As já pagas continuam no histórico.</p>
      <footer className="form-rodape">
        <button type="submit" className="btn primario">
          Encerrar
        </button>
      </footer>
    </form>
  )
}

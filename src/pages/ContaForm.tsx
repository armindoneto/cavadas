import { useState, type FormEvent } from 'react'
import type { Conta, NovaRecorrencia } from '../types'
import type { Dados } from '../data/useDados'
import { repo } from '../data'
import { CredorSelect } from '../components/CredorSelect'
import { deslocarMes, formatarData, formatarMoeda, hojeISO, mascaraValor, mesAtual, parseValor } from '../utils/format'
import { nomeMesCurto, vencimentoNoMes } from '../utils/recorrencia'

type Tipo = 'unica' | 'parcelada' | 'mensal'

interface Props {
  dados: Dados
  conta: Conta | null
  /** Mês aberto na tela (padrão para datas) */
  mes: string
  /** Chamado depois de salvar, com o mês para onde a tela deve ir */
  onSalvo: (mes: string) => void
  tipoInicial?: Tipo
}

/** Lançar conta (única, parcelada ou mensal) ou editar uma conta existente. */
export function ContaForm({ dados, conta, mes, onSalvo, tipoInicial = 'unica' }: Props) {
  const [tipo, setTipo] = useState<Tipo>(tipoInicial)
  const vencPadrao = mes === mesAtual() ? hojeISO() : `${mes}-10`
  const [vencimento, setVencimento] = useState(conta?.vencimento ?? vencPadrao)
  const [valor, setValor] = useState(conta ? mascaraValor(conta.valor.toFixed(2)) : '')
  const [fornecedorId, setFornecedorId] = useState(conta?.fornecedorId ?? '')
  const [descricao, setDescricao] = useState(conta?.descricao ?? '')
  const [parcelas, setParcelas] = useState(2)
  const [mensal, setMensal] = useState<MensalCampos>(() => mensalPadrao(mes))
  const [erro, setErro] = useState('')
  // Parcela: aplicar o novo valor também às parcelas seguintes (marcado por padrão)
  const [valorNasSeguintes, setValorNasSeguintes] = useState(true)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    const v = parseValor(valor)
    if (!fornecedorId) return setErro('Selecione o credor.')
    if (!Number.isFinite(v) || v <= 0) return setErro('Informe um valor maior que zero.')
    const desc = descricao.trim() || undefined

    if (conta) {
      if (!vencimento) return setErro('Informe a data de vencimento.')
      // Salvar uma conta mensal estimada confirma o valor/vencimento
      try {
        await repo.atualizarConta(conta.id, { vencimento, valor: v, fornecedorId, descricao: desc, aConfirmar: false })
        if (temSeguintes && v !== conta.valor && valorNasSeguintes) {
          await repo.atualizarValorParcelasSeguintes(conta.parcelamentoId!, conta.parcela!, v)
        }
      } finally {
        await dados.recarregar()
      }
      return onSalvo(vencimento.slice(0, 7))
    }

    if (tipo === 'unica') {
      if (!vencimento) return setErro('Informe a data de vencimento.')
      await repo.criarConta({ vencimento, valor: v, fornecedorId, descricao: desc })
      await dados.recarregar()
      return onSalvo(vencimento.slice(0, 7))
    }

    if (tipo === 'parcelada') {
      if (!vencimento) return setErro('Informe o vencimento da 1ª parcela.')
      if (!Number.isInteger(parcelas) || parcelas < 2 || parcelas > 120) return setErro('Informe de 2 a 120 parcelas.')
      await repo.criarParcelamento({ fornecedorId, descricao: desc, valorParcela: v, totalParcelas: parcelas, primeiroVencimento: vencimento })
      await dados.recarregar()
      return onSalvo(vencimento.slice(0, 7))
    }

    const problema = validarMensal(mensal)
    if (problema) return setErro(problema)
    await repo.criarRecorrencia(recorrenciaDosCampos(mensal, fornecedorId, desc, v))
    await dados.garantirContasMensais([mensal.inicio])
    await dados.recarregar()
    onSalvo(mensal.inicio)
  }

  const v = parseValor(valor)
  const temSeguintes = !!(conta?.parcelamentoId && conta.parcela && conta.parcela < (conta.totalParcelas ?? 0))
  const valorMudou = !!conta && Number.isFinite(v) && v > 0 && v !== conta.valor
  return (
    <form className="form" onSubmit={salvar}>
      {!conta && (
        <div className="segmentado">
          <button type="button" className={tipo === 'unica' ? 'ativo' : ''} onClick={() => setTipo('unica')}>
            Única
          </button>
          <button type="button" className={tipo === 'parcelada' ? 'ativo' : ''} onClick={() => setTipo('parcelada')}>
            Parcelada
          </button>
          <button type="button" className={tipo === 'mensal' ? 'ativo' : ''} onClick={() => setTipo('mensal')}>
            Todo mês
          </button>
        </div>
      )}

      {conta?.recorrenciaId && (
        <p className="nota-form">
          🔁 Conta mensal de {nomeMesCurto(conta.competencia!)}. A alteração vale só para este mês; para mudar os próximos meses, use{' '}
          <strong>Contas mensais</strong>.
        </p>
      )}
      {conta?.parcela && (
        <p className="nota-form">
          Parcela {conta.parcela}/{conta.totalParcelas}.{' '}
          {temSeguintes ? 'Data e descrição mudam só nesta parcela.' : 'A alteração vale só para esta parcela.'}
        </p>
      )}
      {conta?.aConfirmar && (
        <p className="nota-form a-confirmar">Valor e/ou vencimento estimados. Confira com a conta recebida e salve para confirmar.</p>
      )}

      <label>
        Credor
        <CredorSelect dados={dados} valor={fornecedorId} onChange={setFornecedorId} />
      </label>

      {tipo === 'mensal' && !conta ? (
        <CamposMensal valor={valor} setValor={setValor} campos={mensal} setCampos={setMensal} />
      ) : (
        <div className="grade-2">
          <label>
            {tipo === 'parcelada' ? 'Vencimento da 1ª parcela' : 'Vencimento'}
            <input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} required />
          </label>
          <label>
            {tipo === 'parcelada' ? 'Valor de cada parcela (R$)' : 'Valor (R$)'}
            <input inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(mascaraValor(e.target.value))} required />
          </label>
        </div>
      )}

      {tipo === 'parcelada' && !conta && (
        <>
          <label>
            Quantidade de parcelas
            <input type="number" min={2} max={120} value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))} />
          </label>
          {Number.isFinite(v) && v > 0 && parcelas >= 2 && vencimento && (
            <p className="nota-form">
              {parcelas}x de {formatarMoeda(v)} = <strong>{formatarMoeda(v * parcelas)}</strong>, de {formatarData(vencimento)} a{' '}
              {formatarData(vencimentoNoMes(Number(vencimento.slice(8)), deslocarMes(vencimento.slice(0, 7), parcelas - 1)))}.
            </p>
          )}
        </>
      )}

      {temSeguintes && valorMudou && (
        <label className="check destaque-check">
          <input type="checkbox" checked={valorNasSeguintes} onChange={(e) => setValorNasSeguintes(e.target.checked)} />
          Usar {formatarMoeda(v)} também nas parcelas seguintes ainda não pagas ({conta!.parcela! + 1}/{conta!.totalParcelas} a{' '}
          {conta!.totalParcelas}/{conta!.totalParcelas})
        </label>
      )}

      <label>
        Descrição <span className="sub">(opcional)</span>
        <input
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          placeholder={tipo === 'mensal' ? 'Ex.: Conta de luz, aluguel' : 'Ex.: NF 1234'}
        />
      </label>

      {erro && <p className="erro">{erro}</p>}
      <footer className="form-rodape">
        <button type="submit" className="btn primario">
          {conta ? 'Salvar' : tipo === 'parcelada' ? `Lançar ${parcelas} parcelas` : tipo === 'mensal' ? 'Criar conta mensal' : 'Salvar'}
        </button>
      </footer>
    </form>
  )
}

/* ---------- Campos de conta mensal (usados também na página Contas mensais) ---------- */

export interface MensalCampos {
  valorVariavel: boolean
  diaVencimento: number
  vencimentoVariavel: boolean
  inicio: string
  temFim: boolean
  fim: string
}

export const mensalPadrao = (mes: string): MensalCampos => ({
  valorVariavel: false,
  diaVencimento: 10,
  vencimentoVariavel: false,
  inicio: mes,
  temFim: false,
  fim: deslocarMes(mes, 11),
})

export function validarMensal(c: MensalCampos): string | null {
  if (!/^\d{4}-\d{2}$/.test(c.inicio)) return 'Informe o mês de início.'
  if (c.temFim && (!/^\d{4}-\d{2}$/.test(c.fim) || c.fim < c.inicio)) return 'O mês final deve ser igual ou depois do início.'
  return null
}

export const recorrenciaDosCampos = (c: MensalCampos, fornecedorId: string, descricao: string | undefined, valor: number): NovaRecorrencia => ({
  fornecedorId,
  descricao,
  valor,
  valorVariavel: c.valorVariavel,
  diaVencimento: c.diaVencimento,
  vencimentoVariavel: c.vencimentoVariavel,
  inicio: c.inicio,
  fim: c.temFim ? c.fim : null,
})

export function CamposMensal({
  valor,
  setValor,
  campos: c,
  setCampos,
}: {
  valor: string
  setValor: (v: string) => void
  campos: MensalCampos
  setCampos: (f: (c: MensalCampos) => MensalCampos) => void
}) {
  const set = (m: Partial<MensalCampos>) => setCampos((x) => ({ ...x, ...m }))
  return (
    <>
      <div className="grade-2">
        <label>
          {c.valorVariavel ? 'Valor aproximado (R$)' : 'Valor (R$)'}
          <input inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(mascaraValor(e.target.value))} required />
        </label>
        <label>
          {c.vencimentoVariavel ? 'Dia aproximado do vencimento' : 'Dia do vencimento'}
          <select value={c.diaVencimento} onChange={(e) => set({ diaVencimento: Number(e.target.value) })}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                Dia {d}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={c.valorVariavel} onChange={(e) => set({ valorVariavel: e.target.checked })} />
        O valor muda a cada mês
      </label>
      <label className="check">
        <input type="checkbox" checked={c.vencimentoVariavel} onChange={(e) => set({ vencimentoVariavel: e.target.checked })} />
        O dia do vencimento muda a cada mês
      </label>
      {(c.valorVariavel || c.vencimentoVariavel) && (
        <p className="nota-form">
          A conta de cada mês será criada com {c.valorVariavel ? 'o último valor confirmado' : 'este valor'} e marcada como{' '}
          <strong>A confirmar</strong>. Quando a conta chegar, edite e salve com os dados certos.
        </p>
      )}
      <div className="grade-2">
        <label>
          A partir de
          <input type="month" value={c.inicio} onChange={(e) => set({ inicio: e.target.value })} />
        </label>
        <label>
          Até <span className="sub">(opcional)</span>
          {c.temFim ? (
            <input type="month" value={c.fim} min={c.inicio} onChange={(e) => set({ fim: e.target.value })} />
          ) : (
            <button type="button" className="btn" onClick={() => set({ temFim: true })}>
              Sem data para terminar · definir
            </button>
          )}
        </label>
      </div>
      {c.temFim && (
        <button type="button" className="btn link pequeno-link" onClick={() => set({ temFim: false })}>
          Remover data final
        </button>
      )}
    </>
  )
}

/* eslint-disable @typescript-eslint/no-explicit-any */
import type {
  Categoria,
  ConfigEscala,
  Conta,
  Fornecedor,
  Funcionario,
  HorarioEspecial,
  Indisponibilidade,
  Nota,
  Turno,
} from '../../types'
import type { DataRepository } from '../repository'
import { CONFIG_PADRAO } from '../localEscalaRepository'
import { db, ok } from './cliente'

// No banco, "fornecedor" do código se chama "credor" (tabela credores, coluna credor_id).

/* ---------- Conversões linha do banco ⇄ objeto do sistema ---------- */

const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : null) // "06:00:00" → "06:00"
const semVazio = (s: string | null | undefined) => (s ? s : undefined)

const paraCategoria = (r: any): Categoria => ({ id: r.id, nome: r.nome, criadoEm: r.criado_em })
const paraCredor = (r: any): Fornecedor => ({ id: r.id, nome: r.nome, categoriaId: r.categoria_id, criadoEm: r.criado_em })
const paraConta = (r: any): Conta => ({
  id: r.id,
  fornecedorId: r.credor_id,
  valor: Number(r.valor),
  vencimento: r.vencimento,
  descricao: semVazio(r.descricao),
  pago: r.pago,
  dataPagamento: r.data_pagamento,
  pagoPor: r.pago_por,
  criadoEm: r.criado_em,
})
const paraFuncionario = (r: any): Funcionario => ({
  id: r.id,
  nome: r.nome,
  cargo: semVazio(r.cargo),
  ativo: r.ativo,
  criadoEm: r.criado_em,
})
const paraIndisp = (r: any): Indisponibilidade => ({
  id: r.id,
  funcionarioId: r.funcionario_id,
  dataInicio: r.data_inicio,
  dataFim: r.data_fim,
  diaInteiro: r.dia_inteiro,
  horaInicio: hm(r.hora_inicio),
  horaFim: hm(r.hora_fim),
  motivo: semVazio(r.motivo),
  criadoEm: r.criado_em,
})
const paraTurno = (r: any): Turno => ({
  id: r.id,
  funcionarioId: r.funcionario_id,
  data: r.data,
  horaInicio: hm(r.hora_inicio)!,
  horaFim: r.hora_fim === '24:00:00' ? '24:00' : hm(r.hora_fim)!,
  criadoEm: r.criado_em,
})
const paraEspecial = (r: any): HorarioEspecial => ({
  id: r.id,
  data: r.data,
  descricao: r.descricao,
  aberto: r.aberto,
  abertura: r.abertura,
  fechamento: r.fechamento,
})
const paraNota = (r: any): Nota => ({
  id: r.id,
  titulo: r.titulo,
  texto: r.texto,
  criadoEm: r.criado_em,
  atualizadoEm: r.atualizado_em,
})

export const linhas = {
  categoria: (c: Categoria) => ({ id: c.id, nome: c.nome }),
  credor: (f: Fornecedor) => ({ id: f.id, nome: f.nome, categoria_id: f.categoriaId }),
  conta: (c: Partial<Conta>) =>
    limpar({
      id: c.id,
      credor_id: c.fornecedorId,
      valor: c.valor,
      vencimento: c.vencimento,
      descricao: c.descricao === undefined ? undefined : c.descricao || null,
      pago: c.pago,
      data_pagamento: c.dataPagamento,
      pago_por: c.pagoPor,
    }),
  funcionario: (f: Partial<Funcionario>) =>
    limpar({ id: f.id, nome: f.nome, cargo: f.cargo === undefined ? undefined : f.cargo || null, ativo: f.ativo }),
  indisp: (i: Partial<Indisponibilidade>) =>
    limpar({
      id: i.id,
      funcionario_id: i.funcionarioId,
      data_inicio: i.dataInicio,
      data_fim: i.dataFim,
      dia_inteiro: i.diaInteiro,
      hora_inicio: i.horaInicio,
      hora_fim: i.horaFim,
      motivo: i.motivo === undefined ? undefined : i.motivo || null,
    }),
  turno: (t: Pick<Turno, 'funcionarioId' | 'data' | 'horaInicio' | 'horaFim'> & { id?: string }) =>
    limpar({ id: t.id, funcionario_id: t.funcionarioId, data: t.data, hora_inicio: t.horaInicio, hora_fim: t.horaFim }),
  especial: (e: HorarioEspecial) => ({
    id: e.id,
    data: e.data,
    descricao: e.descricao,
    aberto: e.aberto,
    abertura: e.abertura,
    fechamento: e.fechamento,
  }),
  nota: (n: Nota) => ({ id: n.id, titulo: n.titulo, texto: n.texto, criado_em: n.criadoEm, atualizado_em: n.atualizadoEm }),
}

/** Remove chaves undefined (para updates parciais) */
function limpar<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

/** Lê todas as linhas de uma tabela, em páginas (a API devolve no máximo 1000 por vez). */
export async function lerTudo(tabela: string, ordem?: string): Promise<any[]> {
  const pagina = 1000
  const todas: any[] = []
  for (let de = 0; ; de += pagina) {
    let q = db().from(tabela).select('*').range(de, de + pagina - 1)
    if (ordem) q = q.order(ordem)
    q = q.order('id')
    const dados = ok(await q) as any[]
    todas.push(...dados)
    if (dados.length < pagina) return todas
  }
}

async function lerConfig(): Promise<ConfigEscala> {
  const [linha, especiais] = await Promise.all([
    db().from('config_escala').select('*').eq('id', 1).maybeSingle(),
    lerTudo('horarios_especiais', 'data'),
  ])
  const r = ok(linha) as any
  if (!r) return { ...CONFIG_PADRAO, especiais: especiais.map(paraEspecial) }
  return {
    semana: r.semana,
    minimoPadrao: r.minimo_padrao,
    minimos: r.minimos ?? {},
    especiais: especiais.map(paraEspecial),
  }
}

async function gravarConfig(config: ConfigEscala) {
  ok(
    await db()
      .from('config_escala')
      .upsert({ id: 1, semana: config.semana, minimo_padrao: config.minimoPadrao, minimos: config.minimos }),
  )
  // Datas especiais: remove as que saíram e grava as atuais
  const atuais = ok(await db().from('horarios_especiais').select('id')) as { id: string }[]
  const manter = new Set(config.especiais.map((e) => e.id))
  const remover = atuais.map((a) => a.id).filter((id) => !manter.has(id))
  if (remover.length) ok(await db().from('horarios_especiais').delete().in('id', remover))
  if (config.especiais.length) ok(await db().from('horarios_especiais').upsert(config.especiais.map(linhas.especial)))
}

export const supabaseRepository: DataRepository = {
  /* ---------- Categorias e credores ---------- */
  async listarCategorias() {
    return (await lerTudo('categorias')).map(paraCategoria).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  },
  async criarCategoria({ nome }) {
    const limpo = nome.trim()
    const existente = (await this.listarCategorias()).find((c) => c.nome.toLowerCase() === limpo.toLowerCase())
    if (existente) return existente
    return paraCategoria(ok(await db().from('categorias').insert({ nome: limpo }).select().single()))
  },
  async listarFornecedores() {
    return (await lerTudo('credores')).map(paraCredor).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  },
  async criarFornecedor({ nome, categoriaId }) {
    return paraCredor(ok(await db().from('credores').insert({ nome: nome.trim(), categoria_id: categoriaId }).select().single()))
  },
  async atualizarFornecedor(id, dados) {
    const mudancas = limpar({ nome: dados.nome, categoria_id: dados.categoriaId })
    return paraCredor(ok(await db().from('credores').update(mudancas).eq('id', id).select().single()))
  },
  async removerFornecedor(id) {
    const { count } = await db().from('contas').select('id', { count: 'exact', head: true }).eq('credor_id', id)
    if (count) throw new Error('Este credor possui contas lançadas e não pode ser removido.')
    ok(await db().from('credores').delete().eq('id', id))
  },

  /* ---------- Contas ---------- */
  async listarContas() {
    return (await lerTudo('contas', 'vencimento')).map(paraConta)
  },
  async criarConta(dados) {
    const linha = linhas.conta({ ...dados, descricao: dados.descricao?.trim() || '', pago: false })
    return paraConta(ok(await db().from('contas').insert(linha).select().single()))
  },
  async atualizarConta(id, dados) {
    return paraConta(ok(await db().from('contas').update(linhas.conta(dados)).eq('id', id).select().single()))
  },
  async removerConta(id) {
    ok(await db().from('contas').delete().eq('id', id))
  },

  /* ---------- Funcionários ---------- */
  async listarFuncionarios() {
    return (await lerTudo('funcionarios')).map(paraFuncionario).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  },
  async criarFuncionario(dados) {
    const linha = linhas.funcionario({ nome: dados.nome.trim(), cargo: dados.cargo?.trim() || '', ativo: dados.ativo })
    return paraFuncionario(ok(await db().from('funcionarios').insert(linha).select().single()))
  },
  async atualizarFuncionario(id, dados) {
    return paraFuncionario(ok(await db().from('funcionarios').update(linhas.funcionario(dados)).eq('id', id).select().single()))
  },
  async removerFuncionario(id) {
    ok(await db().from('funcionarios').delete().eq('id', id)) // turnos e indisponibilidades saem em cascata
  },

  /* ---------- Indisponibilidades ---------- */
  async listarIndisponibilidades() {
    return (await lerTudo('indisponibilidades', 'data_inicio')).map(paraIndisp)
  },
  async criarIndisponibilidade(dados) {
    return paraIndisp(ok(await db().from('indisponibilidades').insert(linhas.indisp(dados)).select().single()))
  },
  async atualizarIndisponibilidade(id, dados) {
    return paraIndisp(ok(await db().from('indisponibilidades').update(linhas.indisp(dados)).eq('id', id).select().single()))
  },
  async removerIndisponibilidade(id) {
    ok(await db().from('indisponibilidades').delete().eq('id', id))
  },

  /* ---------- Turnos ---------- */
  async listarTurnos() {
    return (await lerTudo('turnos', 'data')).map(paraTurno)
  },
  async definirTurnosDoDia(funcionarioId, data, intervalos) {
    ok(await db().from('turnos').delete().eq('funcionario_id', funcionarioId).eq('data', data))
    if (intervalos.length) {
      ok(await db().from('turnos').insert(intervalos.map((iv) => linhas.turno({ funcionarioId, data, ...iv }))))
    }
  },

  /* ---------- Configuração da escala ---------- */
  obterConfigEscala: lerConfig,
  async salvarConfigEscala(config) {
    await gravarConfig(config)
    return config
  },

  /* ---------- Help Desk ---------- */
  async listarNotas() {
    return (await lerTudo('notas')).map(paraNota).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
  },
  async salvarNota({ id, titulo, texto }) {
    const agora = new Date().toISOString()
    const q = id
      ? db().from('notas').update({ titulo: titulo.trim(), texto, atualizado_em: agora }).eq('id', id)
      : db().from('notas').insert({ titulo: titulo.trim(), texto })
    return paraNota(ok(await q.select().single()))
  },
  async removerNota(id) {
    ok(await db().from('notas').delete().eq('id', id))
  },
}

/* ---------- Backup: substituir todos os dados ---------- */

export interface DadosCompletos {
  categorias: Categoria[]
  fornecedores: Fornecedor[]
  contas: Conta[]
  funcionarios: Funcionario[]
  indisponibilidades: Indisponibilidade[]
  turnos: Turno[]
  config: ConfigEscala
  notas: Nota[]
}

async function inserirEmLotes(tabela: string, registros: object[]) {
  for (let i = 0; i < registros.length; i += 500) {
    ok(await db().from(tabela).insert(registros.slice(i, i + 500)))
  }
}

/** Apaga tudo do schema e grava os dados informados (usado pelo Importar). */
export async function substituirTudo(d: DadosCompletos) {
  for (const t of ['turnos', 'indisponibilidades', 'funcionarios', 'contas', 'credores', 'categorias', 'notas']) {
    ok(await db().from(t).delete().not('id', 'is', null))
  }
  await inserirEmLotes('categorias', d.categorias.map(linhas.categoria))
  await inserirEmLotes('credores', d.fornecedores.map(linhas.credor))
  await inserirEmLotes('contas', d.contas.map((c) => linhas.conta({ ...c, pago: !!c.pago, dataPagamento: c.dataPagamento ?? null, pagoPor: c.pagoPor ?? null })))
  await inserirEmLotes('funcionarios', d.funcionarios.map((f) => linhas.funcionario({ ...f, ativo: f.ativo ?? true })))
  await inserirEmLotes('indisponibilidades', d.indisponibilidades.map((i) => linhas.indisp({ ...i, horaInicio: i.horaInicio ?? null, horaFim: i.horaFim ?? null })))
  await inserirEmLotes('turnos', d.turnos.map(linhas.turno))
  await gravarConfig(d.config)
  await inserirEmLotes('notas', d.notas.map(linhas.nota))
}

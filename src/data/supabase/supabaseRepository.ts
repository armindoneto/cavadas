/* eslint-disable @typescript-eslint/no-explicit-any */
import type {
  Categoria,
  CaixaDia,
  CaixaRetirada,
  Encomenda,
  ConfigEscala,
  Conta,
  Fornecedor,
  Funcionario,
  HorarioEspecial,
  Indisponibilidade,
  Nota,
  NotaMensagem,
  Recorrencia,
  Turno,
} from '../../types'
import type { DataRepository } from '../repository'
import { CONFIG_PADRAO } from '../localEscalaRepository'
import { mudancasNaConta } from '../localRepository'
import { contasAGerar, montarParcelas, recorrenciaCobre } from '../../utils/recorrencia'
import { ordenarNotas } from '../localNotasRepository'
import { db, ok } from './cliente'
import { horasEscaladas, horasParaIntervalos } from '../../utils/escala'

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
  recorrenciaId: r.recorrencia_id,
  competencia: r.competencia,
  aConfirmar: !!r.a_confirmar,
  parcelamentoId: r.parcelamento_id,
  parcela: r.parcela,
  totalParcelas: r.total_parcelas,
  criadoEm: r.criado_em,
})
const paraRecorrencia = (r: any): Recorrencia => ({
  id: r.id,
  fornecedorId: r.credor_id,
  descricao: semVazio(r.descricao),
  valor: Number(r.valor),
  valorVariavel: r.valor_variavel,
  diaVencimento: r.dia_vencimento,
  vencimentoVariavel: r.vencimento_variavel,
  inicio: r.inicio,
  fim: r.fim,
  mesesPulados: r.meses_pulados ?? [],
  criadoEm: r.criado_em,
})
const paraFuncionario = (r: any): Funcionario => ({
  id: r.id,
  nome: r.nome,
  cargo: semVazio(r.cargo),
  categoria: r.categoria === 'administrador' ? 'administrador' : 'funcionario',
  ativo: r.ativo,
  criadoEm: r.criado_em,
})
const paraIndisp = (r: any): Indisponibilidade => ({
  id: r.id,
  funcionarioId: r.funcionario_id,
  dataInicio: r.data_inicio,
  dataFim: r.data_fim,
  diasSemana: r.dias_semana?.length ? r.dias_semana : null,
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
const paraEncomenda = (r: any): Encomenda => ({
  id: r.id,
  produto: r.produto,
  dataEntrega: r.data_entrega,
  horaEntrega: hm(r.hora_entrega),
  valor: Number(r.valor),
  clienteNome: r.cliente_nome,
  clienteTelefone: r.cliente_telefone,
  clienteEmail: r.cliente_email,
  sinalPago: !!r.sinal_pago,
  pago: !!r.pago,
  prazoPagamento: r.prazo_pagamento,
  observacao: r.observacao ?? null,
  entregue: !!r.entregue,
  entregueEm: r.entregue_em,
  criadoEm: r.criado_em,
})
const linhaEncomenda = (e: Partial<Encomenda>) =>
  limpar({
    produto: e.produto?.trim(),
    data_entrega: e.dataEntrega,
    hora_entrega: e.horaEntrega === undefined ? undefined : e.horaEntrega || null,
    valor: e.valor,
    cliente_nome: e.clienteNome?.trim(),
    cliente_telefone: e.clienteTelefone === undefined ? undefined : e.clienteTelefone?.trim() || null,
    cliente_email: e.clienteEmail === undefined ? undefined : e.clienteEmail?.trim() || null,
    sinal_pago: e.sinalPago,
    pago: e.pago,
    prazo_pagamento: e.prazoPagamento === undefined ? undefined : e.prazoPagamento || null,
    observacao: e.observacao === undefined ? undefined : e.observacao?.trim() || null,
    entregue: e.entregue,
    entregue_em: e.entregueEm,
  })
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
const paraCaixaDia = (r: any): CaixaDia => ({
  id: r.id,
  data: r.data,
  valorInicial: num(r.valor_inicial),
  valorInicialConta: num(r.valor_inicial_conta),
  vendasDinheiro: Number(r.vendas_dinheiro ?? 0),
  vendasMaquina: Number(r.vendas_maquina ?? 0),
  pixDireto: Number(r.pix_direto ?? 0),
  pixMaquina: Number(r.pix_maquina ?? 0),
  fechadoEm: r.fechado_em ?? null,
  atualizadoEm: r.atualizado_em,
})
const paraRetirada = (r: any): CaixaRetirada => ({
  id: r.id,
  data: r.data,
  valor: Number(r.valor),
  descricao: r.descricao,
  origem: r.origem === 'conta' ? 'conta' : 'caixa',
  transferencia: !!r.transferencia,
  criadoEm: r.criado_em,
})
const paraMensagem = (r: any): NotaMensagem => ({ id: r.id, notaId: r.nota_id, texto: r.texto, autor: r.autor ?? 'admin', criadoEm: r.criado_em })
const paraNota = (r: any): Nota => ({
  id: r.id,
  titulo: r.titulo,
  texto: r.texto,
  resolvida: !!r.resolvida,
  resolvidaEm: r.resolvida_em ?? null,
  fixada: !!r.fixada,
  arquivada: !!r.arquivada,
  arquivadaEm: r.arquivada_em ?? null,
  criadoEm: r.criado_em,
  atualizadoEm: r.atualizado_em,
})

const linhas = {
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
      recorrencia_id: c.recorrenciaId,
      competencia: c.competencia,
      a_confirmar: c.aConfirmar,
      parcelamento_id: c.parcelamentoId,
      parcela: c.parcela,
      total_parcelas: c.totalParcelas,
    }),
  recorrencia: (r: Partial<Recorrencia>) =>
    limpar({
      credor_id: r.fornecedorId,
      descricao: r.descricao === undefined ? undefined : r.descricao?.trim() || null,
      valor: r.valor,
      valor_variavel: r.valorVariavel,
      dia_vencimento: r.diaVencimento,
      vencimento_variavel: r.vencimentoVariavel,
      inicio: r.inicio,
      fim: r.fim === undefined ? undefined : r.fim || null,
    }),
  funcionario: (f: Partial<Funcionario>) =>
    limpar({ id: f.id, nome: f.nome, cargo: f.cargo === undefined ? undefined : f.cargo || null, categoria: f.categoria, ativo: f.ativo }),
  indisp: (i: Partial<Indisponibilidade>) =>
    limpar({
      id: i.id,
      funcionario_id: i.funcionarioId,
      data_inicio: i.dataInicio,
      data_fim: i.dataFim,
      dias_semana: i.diasSemana === undefined ? undefined : i.diasSemana?.length ? i.diasSemana : null,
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
}

/** Remove chaves undefined (para updates parciais) */
function limpar<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

/** Lê todas as linhas de uma tabela, em páginas (a API devolve no máximo 1000 por vez). */
async function lerTudo(tabela: string, ordem?: string, filtro?: (q: any) => any): Promise<any[]> {
  const pagina = 1000
  const todas: any[] = []
  for (let de = 0; ; de += pagina) {
    let q = db().from(tabela).select('*').range(de, de + pagina - 1)
    if (filtro) q = filtro(q)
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

/** Relê a linha de configuração do banco e grava só a coluna alterada, mesclando as mudanças. */
async function mesclarConfig(coluna: 'semana' | 'minimos', mudancas: Record<number, unknown>) {
  const atual = ok(await db().from('config_escala').select(coluna).eq('id', 1).maybeSingle()) as Record<string, any> | null
  const base = atual?.[coluna] ?? (coluna === 'semana' ? CONFIG_PADRAO.semana : {})
  ok(await db().from('config_escala').update({ [coluna]: { ...base, ...mudancas } }).eq('id', 1))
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
    const conta = ok(await db().from('contas').select('recorrencia_id, competencia').eq('id', id).maybeSingle()) as any
    if (conta?.recorrencia_id && conta.competencia) {
      // Lembra o mês para não recriar a conta mensal (relê e grava só este campo)
      const rec = ok(await db().from('recorrencias').select('meses_pulados').eq('id', conta.recorrencia_id).maybeSingle()) as any
      if (rec) {
        const pulados = [...new Set([...(rec.meses_pulados ?? []), conta.competencia])]
        ok(await db().from('recorrencias').update({ meses_pulados: pulados }).eq('id', conta.recorrencia_id))
      }
    }
    ok(await db().from('contas').delete().eq('id', id))
  },

  /* ---------- Contas mensais ---------- */
  async listarRecorrencias() {
    return (await lerTudo('recorrencias')).map(paraRecorrencia)
  },
  async criarRecorrencia(dados) {
    return paraRecorrencia(ok(await db().from('recorrencias').insert(linhas.recorrencia(dados)).select().single()))
  },
  async atualizarRecorrencia(id, dados, aplicarDesde) {
    const r = paraRecorrencia(ok(await db().from('recorrencias').update(linhas.recorrencia(dados)).eq('id', id).select().single()))
    const abertas = (ok(await db().from('contas').select('*').eq('recorrencia_id', id).eq('pago', false)) as any[]).map(paraConta)
    for (const c of abertas) {
      if (!recorrenciaCobre({ ...r, mesesPulados: [] }, c.competencia!)) {
        ok(await db().from('contas').delete().eq('id', c.id)) // fora do novo período
      } else if (aplicarDesde && c.competencia! >= aplicarDesde) {
        ok(await db().from('contas').update(linhas.conta(mudancasNaConta(r, c))).eq('id', c.id))
      }
    }
    return r
  },
  async removerRecorrencia(id, removerAbertasDesde) {
    ok(await db().from('contas').delete().eq('recorrencia_id', id).eq('pago', false).gte('competencia', removerAbertasDesde))
    ok(await db().from('recorrencias').delete().eq('id', id)) // as contas que ficam perdem o vínculo (on delete set null)
  },
  async gerarContasRecorrentes(meses) {
    const [recs, geradas] = await Promise.all([
      lerTudo('recorrencias'),
      lerTudo('contas', undefined, (q) => q.not('recorrencia_id', 'is', null)),
    ])
    const novas = contasAGerar(recs.map(paraRecorrencia), geradas.map(paraConta), meses)
    if (!novas.length) return 0
    // Se outra aba criou a mesma conta ao mesmo tempo, a do banco prevalece
    const criadas = ok(
      await db()
        .from('contas')
        .upsert(novas.map((n) => linhas.conta({ ...n, pago: false })), { onConflict: 'recorrencia_id,competencia', ignoreDuplicates: true })
        .select('id'),
    ) as any[]
    return criadas.length
  },

  /* ---------- Parcelamentos ---------- */
  async criarParcelamento(dados) {
    const parcelas = montarParcelas({ ...dados, descricao: dados.descricao?.trim() || undefined }, crypto.randomUUID())
    const linhasNovas = parcelas.map((p) => linhas.conta({ ...p, descricao: p.descricao || '', pago: false }))
    return (ok(await db().from('contas').insert(linhasNovas).select()) as any[]).map(paraConta)
  },
  async atualizarValorParcelasSeguintes(parcelamentoId, parcela, valor) {
    ok(await db().from('contas').update({ valor }).eq('parcelamento_id', parcelamentoId).eq('pago', false).gt('parcela', parcela))
  },
  async removerParcelasDesde(parcelamentoId, parcela) {
    ok(await db().from('contas').delete().eq('parcelamento_id', parcelamentoId).eq('pago', false).gte('parcela', parcela))
  },

  /* ---------- Funcionários ---------- */
  async listarFuncionarios() {
    return (await lerTudo('funcionarios')).map(paraFuncionario).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  },
  async criarFuncionario(dados) {
    const linha = linhas.funcionario({ nome: dados.nome.trim(), cargo: dados.cargo?.trim() || '', categoria: dados.categoria ?? 'funcionario', ativo: dados.ativo })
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
  async alterarHorasDoDia(funcionarioId, data, { adicionar = [], remover = [] }) {
    // Lê do banco como o dia está agora e aplica só a mudança
    const salvos = (ok(await db().from('turnos').select('*').eq('funcionario_id', funcionarioId).eq('data', data)) as any[]).map(paraTurno)
    const horas = horasEscaladas(salvos, funcionarioId, data)
    adicionar.forEach((h) => horas.add(h))
    remover.forEach((h) => horas.delete(h))
    await this.definirTurnosDoDia(funcionarioId, data, horasParaIntervalos(horas))
  },

  /* ---------- Configuração da escala ---------- */
  async listarSemanasLiberadas() {
    return (ok(await db().from('semanas_liberadas').select('inicio')) as { inicio: string }[]).map((r) => r.inicio)
  },
  async definirSemanaLiberada(segunda, liberada) {
    if (liberada) ok(await db().from('semanas_liberadas').upsert({ inicio: segunda }, { onConflict: 'inicio', ignoreDuplicates: true }))
    else ok(await db().from('semanas_liberadas').delete().eq('inicio', segunda))
  },
  obterConfigEscala: lerConfig,
  async atualizarHorarioSemana(dias) {
    await mesclarConfig('semana', dias)
  },
  async atualizarMinimos(horas) {
    await mesclarConfig('minimos', horas)
  },
  async salvarHorarioEspecial(especial) {
    // Uma data só pode ter um horário especial: tira outro que esteja na mesma data
    ok(await db().from('horarios_especiais').delete().eq('data', especial.data).neq('id', especial.id))
    ok(await db().from('horarios_especiais').upsert(linhas.especial(especial)))
  },
  async adicionarHorariosEspeciais(especiais) {
    if (!especiais.length) return
    ok(
      await db()
        .from('horarios_especiais')
        .upsert(especiais.map(linhas.especial), { onConflict: 'data', ignoreDuplicates: true }),
    )
  },
  async removerHorarioEspecial(id) {
    ok(await db().from('horarios_especiais').delete().eq('id', id))
  },

  /* ---------- Controle: encomendas ---------- */
  async listarEncomendas() {
    return (await lerTudo('encomendas', 'data_entrega')).map(paraEncomenda).sort(
      (a, b) => a.dataEntrega.localeCompare(b.dataEntrega) || (a.horaEntrega ?? '99').localeCompare(b.horaEntrega ?? '99'),
    )
  },
  async criarEncomenda(dados) {
    return paraEncomenda(ok(await db().from('encomendas').insert(linhaEncomenda(dados)).select().single()))
  },
  async atualizarEncomenda(id, dados) {
    return paraEncomenda(ok(await db().from('encomendas').update(linhaEncomenda(dados)).eq('id', id).select().single()))
  },
  async removerEncomenda(id) {
    ok(await db().from('encomendas').delete().eq('id', id))
  },

  /* ---------- Controle: caixa ---------- */
  async listarCaixaDias() {
    return (await lerTudo('caixa_dias', 'data')).map(paraCaixaDia)
  },
  async salvarCaixaDia(data, campos) {
    // upsert só com os campos alterados: o que não foi enviado fica como está no banco
    const linha = limpar({
      data,
      valor_inicial: campos.valorInicial,
      valor_inicial_conta: campos.valorInicialConta,
      vendas_dinheiro: campos.vendasDinheiro,
      vendas_maquina: campos.vendasMaquina,
      pix_direto: campos.pixDireto,
      pix_maquina: campos.pixMaquina,
      fechado_em: campos.fechadoEm,
      atualizado_em: new Date().toISOString(),
    })
    return paraCaixaDia(ok(await db().from('caixa_dias').upsert(linha, { onConflict: 'data' }).select().single()))
  },
  async listarRetiradas() {
    return (await lerTudo('caixa_retiradas', 'data')).map(paraRetirada)
  },
  async criarRetirada(dados) {
    const linha = {
      data: dados.data,
      valor: dados.valor,
      descricao: dados.descricao?.trim() || null,
      origem: dados.origem,
      transferencia: !!dados.transferencia,
    }
    return paraRetirada(ok(await db().from('caixa_retiradas').insert(linha).select().single()))
  },
  async removerRetirada(id) {
    ok(await db().from('caixa_retiradas').delete().eq('id', id))
  },

  /* ---------- Help Desk ---------- */
  async listarNotas() {
    return ordenarNotas((await lerTudo('notas')).map(paraNota))
  },
  async criarChamado(titulo, mensagem) {
    const nota = paraNota(ok(await db().from('notas').insert({ titulo: titulo.trim(), texto: '' }).select().single()))
    if (mensagem.trim()) await this.enviarMensagem(nota.id, mensagem)
    return nota
  },
  async renomearNota(id, titulo) {
    const mudancas = { titulo: titulo.trim(), atualizado_em: new Date().toISOString() }
    return paraNota(ok(await db().from('notas').update(mudancas).eq('id', id).select().single()))
  },
  async listarMensagens() {
    return (await lerTudo('notas_mensagens', 'criado_em')).map(paraMensagem)
  },
  async enviarMensagem(notaId, texto) {
    const msg = paraMensagem(ok(await db().from('notas_mensagens').insert({ nota_id: notaId, texto: texto.trim() }).select().single()))
    ok(await db().from('notas').update({ atualizado_em: msg.criadoEm }).eq('id', notaId))
    return msg
  },
  async removerMensagem(id) {
    // Se a regra do banco não permitir (mensagem do outro), nada é apagado: avisa
    const apagadas = ok(await db().from('notas_mensagens').delete().eq('id', id).select('id')) as any[]
    if (!apagadas.length) throw new Error('Você só pode excluir as suas próprias mensagens.')
  },
  async obterNotasAtualizacao() {
    const r = ok(await db().from('notas_atualizacao').select('*').eq('id', 1).maybeSingle()) as any
    return { texto: r?.texto ?? '', atualizadoEm: r?.atualizado_em ?? null }
  },
  async salvarNotasAtualizacao(texto) {
    const alteradas = ok(
      await db().from('notas_atualizacao').update({ texto, atualizado_em: new Date().toISOString() }).eq('id', 1).select('id'),
    ) as any[]
    if (!alteradas.length) throw new Error('Somente o desenvolvedor pode editar as Notas de Atualização.')
  },
  async removerNota(id) {
    ok(await db().from('notas').delete().eq('id', id))
  },
  async marcarNotaArquivada(id, arquivada) {
    const mudancas = { arquivada, arquivada_em: arquivada ? new Date().toISOString() : null }
    return paraNota(ok(await db().from('notas').update(mudancas).eq('id', id).select().single()))
  },
  async marcarNotaFixada(id, fixada) {
    return paraNota(ok(await db().from('notas').update({ fixada }).eq('id', id).select().single()))
  },
  async marcarNotaResolvida(id, resolvida) {
    const mudancas = { resolvida, resolvida_em: resolvida ? new Date().toISOString() : null }
    return paraNota(ok(await db().from('notas').update(mudancas).eq('id', id).select().single()))
  },
}

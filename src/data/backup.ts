// Backup dos dados em um arquivo JSON.
// - Modo local: lê/grava as chaves "cavadas:*" do navegador.
// - Supabase: lê/grava as tabelas do banco (serve também para levar os dados
//   do modo local para o Supabase: exporte no navegador antigo e importe aqui).

import type { Categoria, ConfigEscala, Conta, Fornecedor, Funcionario, Indisponibilidade, Nota, Turno } from '../types'
import { repo } from '.'
import { normalizarConfig } from './localEscalaRepository'
import { usandoSupabase } from './supabase/cliente'
import { substituirTudo } from './supabase/supabaseRepository'

const PREFIXO = 'cavadas:'
const IGNORAR = new Set(['cavadas:pagina', 'cavadas:perfil', 'cavadas:token-admin'])

interface Backup {
  app: 'cavadas'
  versao: 1
  exportadoEm: string
  dados: Record<string, unknown>
}

function chavesDoApp(): string[] {
  return Object.keys(localStorage).filter((k) => k.startsWith(PREFIXO) && !IGNORAR.has(k))
}

async function dadosDoBanco(): Promise<Record<string, unknown>> {
  const [categorias, fornecedores, contas, funcionarios, indisponibilidades, turnos, config, notas] = await Promise.all([
    repo.listarCategorias(),
    repo.listarFornecedores(),
    repo.listarContas(),
    repo.listarFuncionarios(),
    repo.listarIndisponibilidades(),
    repo.listarTurnos(),
    repo.obterConfigEscala(),
    repo.listarNotas(),
  ])
  return {
    'cavadas:categorias': categorias,
    'cavadas:fornecedores': fornecedores,
    'cavadas:contas': contas,
    'cavadas:funcionarios': funcionarios,
    'cavadas:indisponibilidades': indisponibilidades,
    'cavadas:turnos': turnos,
    'cavadas:config-escala': config,
    'cavadas:notas': notas,
  }
}

function dadosDoNavegador(): Record<string, unknown> {
  const dados: Record<string, unknown> = {}
  for (const k of chavesDoApp()) {
    const raw = localStorage.getItem(k)
    try {
      dados[k] = raw === null ? null : JSON.parse(raw)
    } catch {
      dados[k] = raw
    }
  }
  return dados
}

export async function exportarDados() {
  const dados = usandoSupabase ? await dadosDoBanco() : dadosDoNavegador()
  const backup: Backup = { app: 'cavadas', versao: 1, exportadoEm: new Date().toISOString(), dados }
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  const carimbo = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', 'h')
  a.href = url
  a.download = `cavadas-backup-${carimbo}.json`
  a.click()
  URL.revokeObjectURL(url)
}

/** Lê o arquivo e substitui os dados atuais. */
export async function importarDados(arquivo: File): Promise<void> {
  let backup: Backup
  try {
    backup = JSON.parse(await arquivo.text())
  } catch {
    throw new Error('O arquivo não é um JSON válido.')
  }
  if (backup?.app !== 'cavadas' || typeof backup.dados !== 'object' || backup.dados === null) {
    throw new Error('Este arquivo não é um backup do sistema Cavadas.')
  }
  const entradas = Object.entries(backup.dados).filter(([k]) => k.startsWith(PREFIXO) && !IGNORAR.has(k))

  if (usandoSupabase) {
    const d = Object.fromEntries(entradas) as Record<string, unknown>
    const lista = <T,>(k: string) => (Array.isArray(d[k]) ? (d[k] as T[]) : [])
    await substituirTudo({
      categorias: lista<Categoria>('cavadas:categorias'),
      fornecedores: lista<Fornecedor>('cavadas:fornecedores'),
      contas: lista<Conta>('cavadas:contas'),
      funcionarios: lista<Funcionario>('cavadas:funcionarios'),
      indisponibilidades: lista<Indisponibilidade>('cavadas:indisponibilidades'),
      turnos: lista<Turno>('cavadas:turnos'),
      config: normalizarConfig((d['cavadas:config-escala'] as Partial<ConfigEscala>) ?? {}),
      notas: lista<Nota>('cavadas:notas'),
    })
    return
  }

  chavesDoApp().forEach((k) => localStorage.removeItem(k))
  for (const [k, v] of entradas) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
}

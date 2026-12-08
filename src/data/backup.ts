// Backup temporário enquanto os dados ficam no localStorage.
// Exporta/importa todas as chaves "cavadas:*" em um arquivo JSON.

const PREFIXO = 'cavadas:'
const IGNORAR = new Set(['cavadas:pagina', 'cavadas:perfil'])

interface Backup {
  app: 'cavadas'
  versao: 1
  exportadoEm: string
  dados: Record<string, unknown>
}

function chavesDoApp(): string[] {
  return Object.keys(localStorage).filter((k) => k.startsWith(PREFIXO) && !IGNORAR.has(k))
}

export function exportarDados() {
  const dados: Record<string, unknown> = {}
  for (const k of chavesDoApp()) {
    const raw = localStorage.getItem(k)
    try {
      dados[k] = raw === null ? null : JSON.parse(raw)
    } catch {
      dados[k] = raw
    }
  }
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

/** Lê o arquivo e substitui os dados atuais. Retorna quantos conjuntos foram importados. */
export async function importarDados(arquivo: File): Promise<number> {
  let backup: Backup
  try {
    backup = JSON.parse(await arquivo.text())
  } catch {
    throw new Error('O arquivo não é um JSON válido.')
  }
  if (backup?.app !== 'cavadas' || typeof backup.dados !== 'object' || backup.dados === null) {
    throw new Error('Este arquivo não é um backup do sistema Cavadas.')
  }
  const entradas = Object.entries(backup.dados).filter(([k]) => k.startsWith(PREFIXO))
  chavesDoApp().forEach((k) => localStorage.removeItem(k))
  for (const [k, v] of entradas) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
  return entradas.length
}

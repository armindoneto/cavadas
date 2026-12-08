import { useSyncExternalStore } from 'react'
import { estadoSync, ouvirSync } from '../data/sincronizacao'
import { usandoSupabase } from '../data/supabase/cliente'

const hora = (d: Date | null) =>
  d ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--:--'

/** Indicador de sincronização com o banco, no rodapé do menu. */
export function IndicadorSync({ onSincronizar }: { onSincronizar: () => void }) {
  const { status, ultimaSync, erro } = useSyncExternalStore(ouvirSync, estadoSync)

  if (!usandoSupabase) {
    return (
      <div className="sync sync-local" title="Sem Supabase configurado: os dados ficam só neste navegador">
        <span className="sync-icone">●</span>
        <div className="sync-textos">
          <strong>Modo local</strong>
          <small>Dados neste navegador</small>
        </div>
      </div>
    )
  }

  const titulo = {
    sincronizado: 'Sincronizado',
    salvando: 'Salvando…',
    carregando: 'Atualizando…',
    erro: 'Erro ao salvar',
    offline: 'Sem internet',
  }[status]
  const detalhe = {
    sincronizado: ultimaSync ? `Atualizado às ${hora(ultimaSync)}` : 'Conectado ao banco',
    salvando: 'Enviando ao banco de dados',
    carregando: 'Buscando dados do banco',
    erro: erro || 'Falha de conexão',
    offline: 'Alterações não serão salvas',
  }[status]
  const ocupado = status === 'salvando' || status === 'carregando'

  return (
    <div className={`sync sync-${status}`} title={status === 'erro' ? erro ?? '' : `${titulo} · ${detalhe}`}>
      <span className="sync-icone">{ocupado ? <span className="sync-girando" /> : status === 'sincronizado' ? '✓' : status === 'erro' ? '!' : '⦸'}</span>
      <div className="sync-textos">
        <strong>{titulo}</strong>
        <small>{detalhe}</small>
      </div>
      <button className="sync-botao" onClick={onSincronizar} disabled={ocupado} title={status === 'erro' ? 'Tentar de novo' : 'Sincronizar agora'}>
        ↻
      </button>
    </div>
  )
}

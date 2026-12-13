import { useEffect, useState } from 'react'
import type { Perfil } from '../data/acesso'
import { usandoSupabase } from '../data/supabase/cliente'
import { IndicadorSync } from './IndicadorSync'

export interface ItemCelular {
  id: string
  rotulo: string
  alerta?: number
}

export interface GrupoCelular {
  id: string
  rotuloCurto: string
  icone: string
  itens: ItemCelular[]
}

interface Props {
  grupos: GrupoCelular[]
  pagina: string
  tituloPagina: string
  irPara: (pagina: string) => void
  perfil: Perfil | null
  /** Abre a janela de senha (sem acesso) */
  entrar: () => void
  sair: () => void
  alterarSenha: () => void
  sincronizar: () => void
}

/**
 * Navegação do celular: barra superior com o nome da tela e barra inferior com abas.
 * Contas e Escala abrem uma bandeja com os submenus; Acesso mostra sincronização, senha e sair.
 */
export function MenuCelular({ grupos, pagina, tituloPagina, irPara, perfil, entrar, sair, alterarSenha, sincronizar }: Props) {
  const [bandeja, setBandeja] = useState<string | null>(null)
  const admin = perfil !== null

  // Fecha a bandeja ao trocar de tela ou apertar Esc
  useEffect(() => setBandeja(null), [pagina])
  useEffect(() => {
    if (!bandeja) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setBandeja(null)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [bandeja])

  // Funcionamento não está no menu, mas faz parte da Escala
  const grupoAtual = pagina === 'funcionamento' ? 'escala' : grupos.find((g) => g.itens.some((i) => i.id === pagina))?.id
  const grupoAberto = grupos.find((g) => g.id === bandeja)
  const alternar = (id: string) => setBandeja((b) => (b === id ? null : id))

  return (
    <>
      <header className="topo-celular">
        <img src="/logo-claro.png" alt="Cavadas Padaria" />
        <span className="topo-titulo">{tituloPagina}</span>
      </header>

      {bandeja && (
        <div className="bandeja-fundo" onClick={() => setBandeja(null)}>
          <div className="bandeja" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Menu">
            <div className="bandeja-alca" />
            {grupoAberto && (
              <>
                <p className="bandeja-titulo">
                  {grupoAberto.icone} {grupoAberto.rotuloCurto}
                </p>
                {grupoAberto.itens.map((i) => (
                  <button key={i.id} className={`bandeja-item ${pagina === i.id ? 'ativo' : ''}`} onClick={() => irPara(i.id)}>
                    {i.rotulo}
                    {!!i.alerta && <span className="contador">{i.alerta}</span>}
                  </button>
                ))}
              </>
            )}
            {bandeja === 'acesso' && admin && (
              <>
                <p className="bandeja-titulo">🔓 {perfil === 'dev' ? 'Desenvolvedor' : 'Administração'}</p>
                <div className="bandeja-sync">
                  <IndicadorSync onSincronizar={sincronizar} />
                </div>
                {usandoSupabase && (
                  <button
                    className="bandeja-item"
                    onClick={() => {
                      setBandeja(null)
                      alterarSenha()
                    }}
                  >
                    🔑 Alterar senha
                  </button>
                )}
                <button
                  className="bandeja-item sair"
                  onClick={() => {
                    setBandeja(null)
                    sair()
                  }}
                >
                  Sair da Administração
                </button>
              </>
            )}
            <p className="bandeja-creditos">2026 - v{__VERSAO__} - Desenvolvido por Armindo Neto</p>
          </div>
        </div>
      )}

      <nav className="abas-celular">
        {grupos.map((g) => {
          const alertas = g.itens.reduce((s, i) => s + (i.alerta ?? 0), 0)
          return (
            <button
              key={g.id}
              className={`aba ${grupoAtual === g.id ? 'atual' : ''} ${bandeja === g.id ? 'aberta' : ''}`}
              onClick={() => alternar(g.id)}
            >
              <span className="aba-icone">
                {g.icone}
                {alertas > 0 && <span className="aba-alerta">{alertas > 99 ? '99+' : alertas}</span>}
              </span>
              <span className="aba-rotulo">{g.rotuloCurto}</span>
            </button>
          )
        })}
        {admin && (
          <button className={`aba ${pagina === 'anotacoes' ? 'atual' : ''}`} onClick={() => irPara('anotacoes')}>
            <span className="aba-icone">📝</span>
            <span className="aba-rotulo">Help Desk</span>
          </button>
        )}
        <button
          className={`aba ${bandeja === 'acesso' ? 'aberta' : ''} ${admin ? 'acesso-ativo' : ''}`}
          onClick={() => (admin ? alternar('acesso') : entrar())}
        >
          <span className="aba-icone">{admin ? '🔓' : '🔒'}</span>
          <span className="aba-rotulo">{admin ? (perfil === 'dev' ? 'Dev' : 'Admin') : 'Entrar'}</span>
        </button>
      </nav>
    </>
  )
}

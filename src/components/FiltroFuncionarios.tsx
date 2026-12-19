import { useState } from 'react'
import type { Funcionario } from '../types'
import type { FiltroEscala } from '../data/useOcultos'
import { Modal } from './Modal'

interface Props {
  funcionarios: Funcionario[]
  filtro: FiltroEscala
}

/** Botão "Filtro" da escala: escolhe quais funcionários ficam ocultos (comum à Escala diária e à mensal) */
export function FiltroFuncionarios({ funcionarios, filtro }: Props) {
  const [aberto, setAberto] = useState(false)
  const ativos = funcionarios.filter((f) => f.ativo)
  const qtdOcultos = ativos.filter((f) => filtro.ocultos.has(f.id)).length

  return (
    <>
      <button className={`btn filtro-escala ${qtdOcultos ? 'com-ocultos' : ''}`} onClick={() => setAberto(true)} title="Escolher quais funcionários aparecem na escala">
        👥 Filtro{qtdOcultos ? ` · ${qtdOcultos} oculto${qtdOcultos > 1 ? 's' : ''}` : ''}
      </button>
      <Modal titulo="Funcionários na escala" aberto={aberto} onFechar={() => setAberto(false)}>
        <div className="form">
          <p className="sub">
            Desmarque para ocultar a linha do funcionário na Escala diária e na Escala mensal. Vale para as duas
            páginas, neste aparelho. A cobertura de cada hora continua contando todos.
          </p>
          {ativos.length === 0 ? (
            <div className="vazio">Nenhum funcionário ativo.</div>
          ) : (
            <ul className="lista-filtro-func">
              {ativos.map((f) => {
                const visivel = !filtro.ocultos.has(f.id)
                return (
                  <li key={f.id} className={visivel ? '' : 'oculto'}>
                    <label className="check">
                      <input type="checkbox" checked={visivel} onChange={(e) => filtro.definir(f.id, !e.target.checked)} />
                      <span>
                        <strong>{f.nome}</strong>
                        {f.cargo && <span className="sub"> · {f.cargo}</span>}
                      </span>
                    </label>
                    <span className={`badge categoria-${f.categoria}`}>{f.categoria === 'administrador' ? 'Administrador' : 'Funcionário'}</span>
                    {!visivel && <span className="badge aberta">Oculto</span>}
                  </li>
                )
              })}
            </ul>
          )}
          <footer className="form-rodape">
            <button type="button" className="btn" onClick={filtro.mostrarTodos} disabled={!qtdOcultos}>
              Mostrar todos
            </button>
            <button type="button" className="btn primario" onClick={() => setAberto(false)}>
              Pronto
            </button>
          </footer>
        </div>
      </Modal>
    </>
  )
}

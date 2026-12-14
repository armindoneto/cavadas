import { localControleRepository } from './localControleRepository'
import { localEscalaRepository } from './localEscalaRepository'
import { localNotasRepository } from './localNotasRepository'
import { localRepository } from './localRepository'
import type { DataRepository } from './repository'
import { usandoSupabase } from './supabase/cliente'
import { supabaseRepository } from './supabase/supabaseRepository'

/**
 * Com as variáveis do Supabase configuradas, os dados ficam no banco.
 * Sem elas, ficam no navegador (modo local, para testes).
 */
export const repo: DataRepository = usandoSupabase
  ? supabaseRepository
  : { ...localRepository, ...localEscalaRepository, ...localNotasRepository, ...localControleRepository }

export { usandoSupabase }

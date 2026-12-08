import { localEscalaRepository } from './localEscalaRepository'
import { localNotasRepository } from './localNotasRepository'
import { localRepository } from './localRepository'
import type { DataRepository } from './repository'

// Troque aqui pelas implementações do Supabase quando estiverem prontas.
export const repo: DataRepository = { ...localRepository, ...localEscalaRepository, ...localNotasRepository }

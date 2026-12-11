/**
 * Persistencia del taller. Un único taller por navegador, sin red.
 */

import {
  WORKSHOP_VERSION,
  parseWorkshop,
  serializeWorkshop,
  type WorkshopState,
} from './workshop'

const KEY = 'corriente.workshop.v1'

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function loadWorkshop(): WorkshopState | null {
  const store = storage()
  if (!store) return null
  try {
    return parseWorkshop(store.getItem(KEY))
  } catch {
    return null
  }
}

export function saveWorkshop(state: WorkshopState): void {
  const store = storage()
  if (!store) return
  try {
    store.setItem(KEY, serializeWorkshop({ ...state, version: WORKSHOP_VERSION }))
  } catch {
    // Cuota llena o modo privado: el taller sigue en memoria.
  }
}

export function clearWorkshop(): void {
  const store = storage()
  if (!store) return
  try {
    store.removeItem(KEY)
  } catch {
    // Nada que hacer.
  }
}

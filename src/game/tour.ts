const KEY = 'corriente.tour.v1'

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function tourHasBeenSeen(): boolean {
  const store = storage()
  if (!store) return false
  try {
    return store.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function markTourSeen(): void {
  const store = storage()
  if (!store) return
  try {
    store.setItem(KEY, '1')
  } catch {
    // Sin almacenamiento el tour volverá a mostrarse.
  }
}

export function resetTour(): void {
  const store = storage()
  if (!store) return
  try {
    store.removeItem(KEY)
  } catch {
    // Nada que hacer.
  }
}

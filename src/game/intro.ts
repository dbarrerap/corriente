const KEY = 'corriente.intro.v1'

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function introHasBeenSeen(): boolean {
  const store = storage()
  if (!store) return false
  try {
    return store.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function markIntroSeen(): void {
  const store = storage()
  if (!store) return
  try {
    store.setItem(KEY, '1')
  } catch {
    // Sin almacenamiento: la introducción volverá a mostrarse.
  }
}

export function resetIntro(): void {
  const store = storage()
  if (!store) return
  try {
    store.removeItem(KEY)
  } catch {
    // Nada que hacer.
  }
}

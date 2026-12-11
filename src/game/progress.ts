/**
 * Progreso persistente entre sesiones. Guarda el reto actual, los desbloqueados
 * y el mejor tiempo de cada reto. Sin cuenta ni servidor.
 */

export interface ChallengeBest {
  seconds: number
  burns: number
}

export interface Progress {
  version: number
  unlocked: number
  lastIndex: number
  best: Record<string, ChallengeBest>
}

const KEY = 'corriente.progress.v1'
const VERSION = 1

export function emptyProgress(): Progress {
  return { version: VERSION, unlocked: 0, lastIndex: 0, best: {} }
}

export function recordCompletion(
  current: Progress,
  challengeId: string,
  index: number,
  seconds: number,
  burns: number,
  total: number,
): Progress {
  const previous = current.best[challengeId]
  const best =
    previous && previous.seconds <= seconds
      ? previous
      : { seconds: Math.round(seconds * 10) / 10, burns }
  return {
    ...current,
    unlocked: Math.max(current.unlocked, Math.min(total - 1, index + 1)),
    lastIndex: Math.min(total - 1, index + 1),
    best: { ...current.best, [challengeId]: best },
  }
}

export function touchIndex(current: Progress, index: number): Progress {
  return { ...current, lastIndex: index }
}

export function loadProgress(): Progress | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Progress> | null
    if (!parsed || parsed.version !== VERSION) return null
    if (typeof parsed.unlocked !== 'number' || typeof parsed.lastIndex !== 'number') return null
    if (!parsed.best || typeof parsed.best !== 'object') return null
    return {
      version: VERSION,
      unlocked: Math.max(0, Math.floor(parsed.unlocked)),
      lastIndex: Math.max(0, Math.floor(parsed.lastIndex)),
      best: parsed.best,
    }
  } catch {
    return null
  }
}

export function saveProgress(progress: Progress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(progress))
  } catch {
    // Modo privado o cuota llena: la partida sigue en memoria.
  }
}

export function clearProgress(): void {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Nada que hacer.
  }
}

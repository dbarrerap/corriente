/**
 * Progreso persistente entre sesiones. Guarda la era activa, el progreso de
 * cada era y los nodos de la Ruta de desarrollo. Sin cuenta ni servidor.
 *
 * Los campos planos (`unlocked`, `lastIndex`, `best`) son un espejo de la era
 * activa para no duplicar lógica en la UI. `eras` conserva el progreso de las
 * dos eras al cambiar entre ellas.
 */

export interface ChallengeBest {
  seconds: number
  burns: number
}

export type EraId = 0 | 1

export interface EraProgress {
  unlocked: number
  lastIndex: number
  best: Record<string, ChallengeBest>
}

export interface DevelopmentProgress {
  unlockedNodes: string[]
  spentPoints: number
}

export interface Progress {
  version: number
  era: EraId
  unlocked: number
  lastIndex: number
  best: Record<string, ChallengeBest>
  eras: Record<'0' | '1', EraProgress>
  development: DevelopmentProgress
}

const KEY = 'corriente.progress.v2'
const LEGACY_KEY = 'corriente.progress.v1'
const VERSION = 2
const INITIAL_NODES = ['electricity']

export function emptyEraProgress(): EraProgress {
  return { unlocked: 0, lastIndex: 0, best: {} }
}

export function emptyProgress(): Progress {
  return {
    version: VERSION,
    era: 0,
    unlocked: 0,
    lastIndex: 0,
    best: {},
    eras: { '0': emptyEraProgress(), '1': emptyEraProgress() },
    development: { unlockedNodes: [...INITIAL_NODES], spentPoints: 0 },
  }
}

function syncActiveEra(current: Progress): Progress {
  const eras = {
    ...current.eras,
    [String(current.era) as '0' | '1']: {
      unlocked: current.unlocked,
      lastIndex: current.lastIndex,
      best: current.best,
    },
  }
  return { ...current, eras }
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
  const next: Progress = {
    ...current,
    unlocked: Math.max(current.unlocked, Math.min(total - 1, index + 1)),
    lastIndex: Math.min(total - 1, index + 1),
    best: { ...current.best, [challengeId]: best },
  }
  return syncActiveEra(next)
}

export function touchIndex(current: Progress, index: number): Progress {
  return syncActiveEra({ ...current, lastIndex: index })
}

/** Cambia la era activa guardando el espejo de la era actual. */
export function switchEra(current: Progress, era: EraId): Progress {
  if (current.era === era) return current
  const synced = syncActiveEra(current)
  const target = synced.eras[String(era) as '0' | '1']
  return {
    ...synced,
    era,
    unlocked: target.unlocked,
    lastIndex: target.lastIndex,
    best: target.best,
  }
}

export function unlockDevelopmentNode(
  current: Progress,
  node: string,
  cost = 1,
): Progress {
  if (current.development.unlockedNodes.includes(node)) return current
  return {
    ...current,
    development: {
      ...current.development,
      unlockedNodes: [...current.development.unlockedNodes, node],
      spentPoints: current.development.spentPoints + cost,
    },
  }
}

export function availableDevelopmentPoints(current: Progress, patents: number): number {
  return Math.max(0, Math.floor(patents) - current.development.spentPoints)
}

export function clearProgress(): void {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Nada que hacer.
  }
  try {
    window.localStorage.removeItem(LEGACY_KEY)
  } catch {
    // Nada que hacer.
  }
}

export function saveProgress(progress: Progress): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(progress))
  } catch {
    // Modo privado o cuota llena: la partida sigue en memoria.
  }
}

function normalizeEra(raw: unknown): EraProgress | null {
  if (!raw || typeof raw !== 'object') return null
  const parsed = raw as Partial<EraProgress>
  if (typeof parsed.unlocked !== 'number' || typeof parsed.lastIndex !== 'number') return null
  if (!parsed.best || typeof parsed.best !== 'object') return null
  return {
    unlocked: Math.max(0, Math.floor(parsed.unlocked)),
    lastIndex: Math.max(0, Math.floor(parsed.lastIndex)),
    best: parsed.best,
  }
}

function normalizeDevelopment(raw: unknown): DevelopmentProgress {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<DevelopmentProgress>
  const nodes = Array.isArray(parsed.unlockedNodes)
    ? parsed.unlockedNodes.filter((node): node is string => typeof node === 'string')
    : []
  return {
    unlockedNodes: Array.from(new Set([...INITIAL_NODES, ...nodes])),
    spentPoints: Math.max(0, Math.floor(parsed.spentPoints ?? 0)),
  }
}

function migrateLegacy(): Progress | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as {
      version?: number
      unlocked?: unknown
      lastIndex?: unknown
      best?: unknown
    } | null
    if (!parsed || parsed.version !== 1) return null
    if (typeof parsed.unlocked !== 'number' || typeof parsed.lastIndex !== 'number') return null
    if (!parsed.best || typeof parsed.best !== 'object') return null
    const legacy: Progress = {
      ...emptyProgress(),
      unlocked: Math.max(0, Math.floor(parsed.unlocked)),
      lastIndex: Math.max(0, Math.floor(parsed.lastIndex)),
      best: parsed.best as Record<string, ChallengeBest>,
    }
    const migrated = syncActiveEra(legacy)
    saveProgress(migrated)
    return migrated
  } catch {
    return null
  }
}

export function loadProgress(): Progress | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return migrateLegacy()
    const parsed = JSON.parse(raw) as Partial<Progress> | null
    if (!parsed || parsed.version !== VERSION) return migrateLegacy()
    if (typeof parsed.unlocked !== 'number' || typeof parsed.lastIndex !== 'number') {
      return migrateLegacy()
    }
    if (!parsed.best || typeof parsed.best !== 'object') return migrateLegacy()
    const era: EraId = parsed.era === 1 ? 1 : 0
    const eras = {
      '0': normalizeEra(parsed.eras?.['0']) ?? emptyEraProgress(),
      '1': normalizeEra(parsed.eras?.['1']) ?? emptyEraProgress(),
    }
    const progress: Progress = {
      version: VERSION,
      era,
      unlocked: Math.max(0, Math.floor(parsed.unlocked)),
      lastIndex: Math.max(0, Math.floor(parsed.lastIndex)),
      best: parsed.best,
      eras,
      development: normalizeDevelopment(parsed.development),
    }
    return syncActiveEra(progress)
  } catch {
    return migrateLegacy()
  }
}

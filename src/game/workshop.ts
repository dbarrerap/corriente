/**
 * Capa incremental del taller. Es un modelo puro: no toca React, ni el DOM, ni
 * el almacenamiento. La simulación sigue viviendo en `src/sim`; aquí solo se
 * decide cuánta chispa produce un tablero, cuánto cuesta cada mejora y qué
 * ocurre al patentar.
 *
 * La producción sale de la física real: cada lámpara aporta como máximo su
 * potencia nominal. Si la sobrecargas, produce lo mismo pero se funde; si la
 * apagas, no produce. Las mejoras multiplican esa base, nunca la sustituyen.
 */

import { BOARD_H, BOARD_W, LAMP_P_RATED, makeBoard } from '../sim/engine'
import type { Board, Cell, Snapshot } from '../sim/types'

export const WORKSHOP_VERSION = 1

/** Chispas producidas en la run necesarias para la siguiente patente. */
export const PATENT_THRESHOLD = 300

/** Bonus permanente por patente. */
export const PATENT_BONUS = 0.2

export type UpgradeId = 'filament' | 'reflector'

export interface UpgradeDef {
  id: UpgradeId
  name: string
  blurb: string
  maxLevel: number
  costs: readonly number[]
  /** Multiplicador de producción por nivel. */
  factor: number
}

export const UPGRADES: readonly UpgradeDef[] = [
  {
    id: 'filament',
    name: 'Filamento',
    blurb: 'Más luz por vatio. Cada nivel multiplica la producción de todas las lámparas.',
    maxLevel: 3,
    costs: [15, 50, 150],
    factor: 1.25,
  },
  {
    id: 'reflector',
    name: 'Reflector',
    blurb: 'Recupera la luz que se escapaba hacia la pared del taller.',
    maxLevel: 2,
    costs: [40, 120],
    factor: 1.15,
  },
]

/** Recompensa única de cada reto, en chispas. */
export const CHALLENGE_REWARDS: Record<string, number> = {
  'primer-contacto': 5,
  'no-la-quemes': 15,
  'dos-bocas': 30,
  'control-remoto': 50,
  'dia-y-noche': 80,
  'el-divisor': 120,
}

/** Dónde estaba el jugador al cerrar la pestaña. */
export type WorkshopMode = 'challenges' | 'workshop'

export interface WorkshopState {
  version: number
  /** Chispas disponibles para comprar. */
  chispas: number
  /** Chispas producidas en esta run; no baja al comprar. */
  runEarned: number
  patents: number
  upgrades: Partial<Record<UpgradeId, number>>
  /** Retos cuya recompensa ya se cobró. */
  claimed: string[]
  board: Board
  /** Último modo abierto, para retomar la sesión donde se dejó. */
  mode: WorkshopMode
}

const KINDS: readonly Cell['kind'][] = ['wire', 'battery', 'lamp', 'resistor', 'switch']

/** Tablero limpio, sin estado térmico, para guardar y restaurar. */
export function sanitizeBoard(board: Board | null | undefined): Board {
  if (
    !board ||
    typeof board.w !== 'number' ||
    typeof board.h !== 'number' ||
    !Array.isArray(board.cells) ||
    board.w < 1 ||
    board.h < 1 ||
    board.cells.length !== board.w * board.h
  ) {
    return makeBoard()
  }

  const cells = board.cells.map((cell): Cell | null => {
    if (!cell || !KINDS.includes(cell.kind)) return null
    const next: Cell = { kind: cell.kind, rot: cell.rot === 1 ? 1 : 0 }
    if (cell.kind === 'resistor') {
      next.value =
        typeof cell.value === 'number' && Number.isFinite(cell.value) && cell.value > 0
          ? cell.value
          : 100
    }
    if (cell.kind === 'switch') next.closed = Boolean(cell.closed)
    // theta/over/burned no se guardan: al cargar el taller, las lámparas están sanas.
    return next
  })

  let probe = typeof board.probe === 'number' ? board.probe : null
  if (probe != null && (probe < 0 || probe >= cells.length || cells[probe]?.kind !== 'wire')) {
    probe = null
  }

  // Tableros guardados con rejillas antiguas (26×15 o 17×10): si el circuito
  // cabe, se traslada al nuevo 15×15 sin perder componentes ni la sonda. Si no cabe,
  // se conserva el tablero original para no recortar el circuito del jugador.
  if (board.w <= BOARD_W && board.h <= BOARD_H) {
    return { w: board.w, h: board.h, cells, probe }
  }

  let minX = board.w
  let minY = board.h
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < board.h; y++) {
    for (let x = 0; x < board.w; x++) {
      if (!cells[y * board.w + x]) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }

  const empty = maxX < 0
  const fits = empty || (maxX - minX + 1 <= BOARD_W && maxY - minY + 1 <= BOARD_H)
  if (!fits) return { w: board.w, h: board.h, cells, probe }

  const ox = empty ? 0 : Math.max(0, maxX - BOARD_W + 1)
  const oy = empty ? 0 : Math.max(0, maxY - BOARD_H + 1)
  const fitted: (Cell | null)[] = new Array(BOARD_W * BOARD_H).fill(null)
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const cell = cells[y * board.w + x]
      if (!cell) continue
      const nx = x - ox
      const ny = y - oy
      if (nx < 0 || ny < 0 || nx >= BOARD_W || ny >= BOARD_H) continue
      fitted[ny * BOARD_W + nx] = cell
    }
  }

  let fittedProbe: number | null = null
  if (probe != null) {
    const nx = (probe % board.w) - ox
    const ny = Math.floor(probe / board.w) - oy
    if (nx >= 0 && ny >= 0 && nx < BOARD_W && ny < BOARD_H) {
      const index = ny * BOARD_W + nx
      if (fitted[index]?.kind === 'wire') fittedProbe = index
    }
  }

  return { w: BOARD_W, h: BOARD_H, cells: fitted, probe: fittedProbe }
}

export function createWorkshop(board: Board = makeBoard(), mode: WorkshopMode = 'challenges'): WorkshopState {
  return {
    version: WORKSHOP_VERSION,
    chispas: 0,
    runEarned: 0,
    patents: 0,
    upgrades: {},
    claimed: [],
    board: sanitizeBoard(board),
    mode,
  }
}

export function upgradeLevel(state: WorkshopState, id: UpgradeId): number {
  return Math.max(0, Math.min(UPGRADES.find((u) => u.id === id)?.maxLevel ?? 0, state.upgrades[id] ?? 0))
}

export function upgradeDef(id: UpgradeId): UpgradeDef {
  return UPGRADES.find((u) => u.id === id) ?? UPGRADES[0]
}

export function nextUpgradeCost(state: WorkshopState, id: UpgradeId): number | null {
  const def = upgradeDef(id)
  const level = upgradeLevel(state, id)
  if (level >= def.maxLevel) return null
  return def.costs[level] ?? null
}

export function canBuyUpgrade(state: WorkshopState, id: UpgradeId): boolean {
  const cost = nextUpgradeCost(state, id)
  return cost != null && state.chispas >= cost
}

export function buyUpgrade(state: WorkshopState, id: UpgradeId): WorkshopState {
  const cost = nextUpgradeCost(state, id)
  const level = upgradeLevel(state, id)
  if (cost == null || state.chispas < cost) return state
  return {
    ...state,
    chispas: state.chispas - cost,
    upgrades: { ...state.upgrades, [id]: level + 1 },
  }
}

export function patentBonus(state: WorkshopState): number {
  return 1 + PATENT_BONUS * state.patents
}

export function productionMultiplier(state: WorkshopState): number {
  let multiplier = patentBonus(state)
  for (const def of UPGRADES) {
    multiplier *= def.factor ** upgradeLevel(state, def.id)
  }
  return multiplier
}

/** Potencia útil de cada lámpara, en vatios. Las fundidas no cuentan. */
export function lampPowers(board: Board, snapshot: Snapshot): number[] {
  const powers: number[] = []
  const total = Math.min(board.cells.length, snapshot.readouts.length)
  for (let i = 0; i < total; i++) {
    const cell = board.cells[i]
    if (cell?.kind !== 'lamp' || cell.burned) continue
    powers.push(Math.abs(snapshot.readouts[i]?.power ?? 0))
  }
  return powers
}

/**
 * Chispas por segundo. Una lámpara a su potencia nominal produce 1 ✦/s.
 * Sobrecargarla no produce más: el exceso solo la calienta y la funde.
 */
export function productionRate(powers: readonly number[], state: WorkshopState): number {
  let base = 0
  for (const power of powers) {
    base += Math.min(Math.max(0, power), LAMP_P_RATED) / LAMP_P_RATED
  }
  return base * productionMultiplier(state)
}

export function productionRateFor(
  board: Board,
  snapshot: Snapshot,
  state: WorkshopState,
): number {
  return productionRate(lampPowers(board, snapshot), state)
}

/**
 * Suma la producción de un intervalo. Es pura: el bucle de React decide cuándo
 * llamarla y cuándo persistir. No hay producción offline en esta capa.
 */
export function accrue(state: WorkshopState, rate: number, dt: number): WorkshopState {
  if (!(rate > 0) || !(dt > 0)) return state
  const gained = rate * dt
  return { ...state, chispas: state.chispas + gained, runEarned: state.runEarned + gained }
}

export function patentsEarned(state: WorkshopState): number {
  return Math.floor(Math.max(0, state.runEarned) / PATENT_THRESHOLD)
}

export function patentAvailable(state: WorkshopState): boolean {
  return patentsEarned(state) > 0
}

export function patentProgress(state: WorkshopState): number {
  return Math.min(1, Math.max(0, state.runEarned / PATENT_THRESHOLD))
}

/** Reinicia la run y convierte lo producido en patentes permanentes. */
export function prestige(state: WorkshopState): WorkshopState {
  const earned = patentsEarned(state)
  if (earned <= 0) return state
  return {
    ...state,
    chispas: 0,
    runEarned: 0,
    patents: state.patents + earned,
    upgrades: {},
  }
}

export function challengeReward(challengeId: string): number {
  return CHALLENGE_REWARDS[challengeId] ?? 0
}

/** Cobra la recompensa de un reto una sola vez. */
export function claimReward(state: WorkshopState, challengeId: string, amount = challengeReward(challengeId)): WorkshopState {
  if (amount <= 0 || state.claimed.includes(challengeId)) return state
  return {
    ...state,
    chispas: state.chispas + amount,
    claimed: [...state.claimed, challengeId],
  }
}

export function serializeWorkshop(state: WorkshopState): string {
  return JSON.stringify({ ...state, board: sanitizeBoard(state.board) }, null, 2)
}

export function parseWorkshop(raw: string | null): WorkshopState | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<WorkshopState> | null
    if (!parsed || parsed.version !== WORKSHOP_VERSION) return null
    if (typeof parsed.chispas !== 'number' || typeof parsed.runEarned !== 'number') return null
    if (typeof parsed.patents !== 'number') return null
    const upgrades: Partial<Record<UpgradeId, number>> = {}
    if (parsed.upgrades && typeof parsed.upgrades === 'object') {
      for (const def of UPGRADES) {
        const level = (parsed.upgrades as Record<string, unknown>)[def.id]
        if (typeof level === 'number' && Number.isFinite(level)) {
          upgrades[def.id] = Math.max(0, Math.min(def.maxLevel, Math.floor(level)))
        }
      }
    }
    const claimed = Array.isArray(parsed.claimed)
      ? parsed.claimed.filter((id): id is string => typeof id === 'string')
      : []
    return {
      version: WORKSHOP_VERSION,
      chispas: Math.max(0, parsed.chispas),
      runEarned: Math.max(0, parsed.runEarned),
      patents: Math.max(0, Math.floor(parsed.patents)),
      upgrades,
      claimed,
      board: sanitizeBoard(parsed.board),
      mode: parsed.mode === 'workshop' ? 'workshop' : 'challenges',
    }
  } catch {
    return null
  }
}

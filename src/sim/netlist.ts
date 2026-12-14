/**
 * Construcción del netlist a partir del tablero de celdas.
 *
 * Cada celda de cable es un conductor que se une a cualquier vecino que
 * presente un terminal hacia ella. Los componentes de dos terminales los
 * reparten según su rotación; el transistor añade una base en un lateral y
 * colector/emisor en el eje perpendicular. Los cables no tienen resistencia
 * propia: son pura conectividad.
 */

import type { Board, Cell, Kind } from './types'

/** 0 = izquierda, 1 = derecha, 2 = arriba, 3 = abajo. */
export const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]

const OPPOSITE = [1, 0, 3, 2] as const

/** Lados del cable que están conectados a un vecino compatible. */
export function connectedSides(board: Board, x: number, y: number): boolean[] {
  const cell = board.cells[y * board.w + x]
  const out = [false, false, false, false]
  if (!cell) return out
  for (let side = 0; side < 4; side++) {
    const nx = x + DIRS[side][0]
    const ny = y + DIRS[side][1]
    if (nx < 0 || ny < 0 || nx >= board.w || ny >= board.h) continue
    const other = board.cells[ny * board.w + nx]
    if (!other) continue
    const ta = terminalAt(cell, side)
    const tb = terminalAt(other, OPPOSITE[side])
    out[side] = ta >= 0 && tb >= 0
  }
  return out
}

export function terminalAt(cell: Cell, side: number): number {
  if (cell.kind === 'wire') return 0
  if (cell.kind === 'transistor') {
    // 0 = base, 1 = colector, 2 = emisor.
    if (cell.rot === 0) {
      if (side === 0) return 0
      if (side === 2) return 1
      if (side === 3) return 2
      return -1
    }
    if (side === 2) return 0
    if (side === 1) return 1
    if (side === 0) return 2
    return -1
  }
  if (cell.rot === 0) {
    if (side === 0) return 0
    if (side === 1) return 1
    return -1
  }
  if (side === 2) return 0
  if (side === 3) return 1
  return -1
}

export type TwoTerminalKind = Exclude<Kind, 'wire' | 'transistor'>

export interface NetlistElement {
  kind: TwoTerminalKind
  cell: number
  a: number
  b: number
  value: number
  closed: boolean
}

export interface TransistorElement {
  cell: number
  base: number
  collector: number
  emitter: number
}

export interface Netlist {
  nodeCount: number
  ground: number
  elements: NetlistElement[]
  /** Red del terminal 0 de cada celda (-1 si está vacía). */
  netAt: Int32Array
  transistors: TransistorElement[]
  battery: NetlistElement | null
}

export const NOMINAL: Record<TwoTerminalKind, number> = {
  battery: 9,
  lamp: 10,
  resistor: 100,
  switch: 0,
}

export function buildNetlist(board: Board): Netlist {
  const { w, h, cells } = board
  const total = w * h
  const parent = new Int32Array(total * 3)
  for (let i = 0; i < parent.length; i++) parent[i] = i

  const find = (start: number): number => {
    let x = start
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]]
      x = parent[x]
    }
    return x
  }
  const union = (a: number, b: number) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  const port = (index: number, terminal: number) => index * 3 + terminal

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const index = y * w + x
      const cell = cells[index]
      if (!cell) continue
      for (let side = 0; side < 4; side++) {
        const nx = x + DIRS[side][0]
        const ny = y + DIRS[side][1]
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const other = cells[ny * w + nx]
        if (!other) continue
        const ta = terminalAt(cell, side)
        const tb = terminalAt(other, OPPOSITE[side])
        if (ta < 0 || tb < 0) continue
        union(port(index, ta), port(ny * w + nx, tb))
      }
    }
  }

  const ids = new Map<number, number>()
  const netAt = new Int32Array(total).fill(-1)
  for (let i = 0; i < total; i++) {
    const cell = cells[i]
    if (!cell) continue
    const terminals = cell.kind === 'wire' ? 1 : cell.kind === 'transistor' ? 3 : 2
    for (let p = 0; p < terminals; p++) {
      const root = find(port(i, p))
      if (!ids.has(root)) ids.set(root, ids.size)
    }
    netAt[i] = ids.get(find(port(i, 0)))!
  }

  const elements: NetlistElement[] = []
  for (let i = 0; i < total; i++) {
    const cell = cells[i]
    if (!cell || cell.kind === 'wire' || cell.kind === 'transistor') continue
    const a = ids.get(find(port(i, 0)))
    const b = ids.get(find(port(i, 1)))
    if (a === undefined || b === undefined) continue
    elements.push({
      kind: cell.kind,
      cell: i,
      a,
      b,
      value: cell.value ?? NOMINAL[cell.kind],
      closed: cell.closed ?? false,
    })
  }

  const transistors: TransistorElement[] = []
  for (let i = 0; i < total; i++) {
    const cell = cells[i]
    if (cell?.kind !== 'transistor') continue
    const base = ids.get(find(port(i, 0)))
    const collector = ids.get(find(port(i, 1)))
    const emitter = ids.get(find(port(i, 2)))
    if (base === undefined || collector === undefined || emitter === undefined) continue
    transistors.push({ cell: i, base, collector, emitter })
  }

  const battery = elements.find((e) => e.kind === 'battery') ?? null

  let ground = 0
  if (battery) {
    ground = battery.b
  } else if (ids.size > 0) {
    // Sin pila: usamos como referencia la red con más celdas.
    const count = new Map<number, number>()
    for (let i = 0; i < total; i++) {
      const net = netAt[i]
      if (net < 0) continue
      count.set(net, (count.get(net) ?? 0) + 1)
    }
    let best = -1
    for (const [net, n] of count) {
      if (n > best) {
        best = n
        ground = net
      }
    }
  }

  return {
    nodeCount: ids.size,
    ground,
    elements,
    netAt,
    transistors,
    battery,
  }
}

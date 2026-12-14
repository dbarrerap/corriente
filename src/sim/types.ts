/**
 * Modelo de datos del tablero y de las lecturas de simulación.
 * Todo aquí es puro: no hay React, ni DOM, ni tiempo real.
 */

export type Kind = 'wire' | 'battery' | 'lamp' | 'resistor' | 'switch' | 'transistor'

/** 0 = horizontal (izquierda/derecha), 1 = vertical (arriba/abajo). */
export type Rot = 0 | 1

export interface Cell {
  kind: Kind
  rot: Rot
  /** Resistencia en ohmios (solo resistor). */
  value?: number
  /** Estado del interruptor (solo switch). */
  closed?: boolean
  /** Temperatura normalizada de la lámpara (0 = fría, 1 = nominal). */
  theta?: number
  /** Tiempo acumulado por encima del umbral de quemado. */
  over?: number
  /** La lámpara se ha fundido: circuito abierto permanente. */
  burned?: boolean
}

/** Terminales de un transistor: base, colector y emisor. */
export type TransistorTerminal = 'base' | 'collector' | 'emitter'

export interface Board {
  w: number
  h: number
  cells: (Cell | null)[]
  /** Índice de la celda del cable donde está colocada la sonda. */
  probe: number | null
}

export interface Readout {
  /** Identificador de red (nodo eléctrico). */
  net: number
  /** Tensión del nodo en ese punto, relativa a la masa. */
  nodeVoltage: number
  /** Caída de tensión en el componente, en voltios (a -> b). 0 en cables. */
  voltage: number
  /** Corriente que atraviesa el componente, en amperios (a -> b). */
  current: number
  /** Potencia disipada, en vatios. */
  power: number
  /** Tensión base-emisor, solo transistor. */
  vbe?: number
  /** Corriente de base, solo transistor (0 en el modelo de interruptor). */
  baseCurrent?: number
  /** Estado de conducción del transistor. */
  on?: boolean
}

export interface Snapshot {
  nodes: number
  /** Lectura por índice de celda. */
  readouts: (Readout | null)[]
  batteryCurrent: number
  batteryPower: number
  hasBattery: boolean
  shortCircuit: boolean
  /** Brillo normalizado por índice de celda (0..1.2). */
  brightness: number[]
  /** Corriente máxima absoluta en cualquier componente. */
  peakCurrent: number
  /** Tensión del nodo bajo la sonda, o null si no hay sonda. */
  probeVoltage: number | null
}

export interface Placed {
  x: number
  y: number
  cell: Cell
}

export const emptyBoard = (w: number, h: number): Board => ({
  w,
  h,
  cells: new Array(w * h).fill(null),
  probe: null,
})

export const cellAt = (board: Board, x: number, y: number): Cell | null => {
  if (x < 0 || y < 0 || x >= board.w || y >= board.h) return null
  return board.cells[y * board.w + x]
}

export const setCellAt = (board: Board, x: number, y: number, cell: Cell | null): Board => {
  if (x < 0 || y < 0 || x >= board.w || y >= board.h) return board
  const cells = board.cells.slice()
  cells[y * board.w + x] = cell
  return { ...board, cells }
}

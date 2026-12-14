/**
 * Motor de simulación de la era 0.
 *
 * Paso fijo, sin aleatoriedad y con doble buffer conceptual: cada paso
 * resuelve la red con los estados del paso anterior y solo después actualiza
 * las temperaturas. Misma entrada => misma salida, bit a bit.
 *
 * Las lámparas son resistencias dependientes de la temperatura: por eso
 * encienden con inercia y se funden si se les exige de más.
 */

import { buildNetlist, type Netlist } from './netlist'
import { solveLinear } from './solver'
import type { Board, Cell, Placed, Readout, Snapshot } from './types'
import { emptyBoard, setCellAt } from './types'

export const BATTERY_V = 9
export const BATTERY_R = 0.3

export const LAMP_NOMINAL_V = 3
export const LAMP_NOMINAL_I = 0.3
export const LAMP_R_HOT = 10
export const LAMP_R_COLD = 2
export const LAMP_P_RATED = 0.9

export const RESISTOR_RATED_W = 0.25
export const RESISTOR_PRESETS = [10, 20, 47, 100, 220, 470] as const

const BURN_THETA = 1.8
const BURN_TIME = 0.55
const THERMAL_TAU = 0.12
const SWITCH_R_ON = 0.02
const SWITCH_R_OFF = 1e8
const SHORT_CIRCUIT_A = 6

// Modelo A: interruptor controlado por tensión con base de alta impedancia.
const TRANSISTOR_VTH_ON = 0.65
const TRANSISTOR_VTH_OFF = 0.5
const TRANSISTOR_R_ON = 5
const TRANSISTOR_R_OFF = 1e8
const TRANSISTOR_BASE_R = 1e9

export const BOARD_W = 15
export const BOARD_H = 15

export const makeBoard = (): Board => emptyBoard(BOARD_W, BOARD_H)

export class Engine {
  board: Board
  snapshot: Snapshot
  private netlist: Netlist
  private dirty = true
  private transistorOn = new Map<number, boolean>()
  private listeners = new Set<() => void>()
  /** Se incrementa en cada cambio estructural, para que React se entere. */
  version = 0
  /** Total de lámparas fundidas desde el inicio; alimenta la telemetría. */
  burnCount = 0

  constructor(board: Board = makeBoard()) {
    this.board = board
    this.netlist = buildNetlist(board)
    this.snapshot = this.emptySnapshot()
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private notify() {
    this.version++
    for (const listener of this.listeners) listener()
  }

  private emptySnapshot(): Snapshot {
    return {
      nodes: 0,
      readouts: new Array(this.board.w * this.board.h).fill(null),
      batteryCurrent: 0,
      batteryPower: 0,
      hasBattery: false,
      shortCircuit: false,
      brightness: new Array(this.board.w * this.board.h).fill(0),
      peakCurrent: 0,
      probeVoltage: null,
    }
  }

  setBoard(board: Board) {
    let next = board
    if (next.probe != null) {
      const cell = next.cells[next.probe]
      if (!cell || cell.kind !== 'wire') next = { ...next, probe: null }
    }
    this.board = next
    this.netlist = buildNetlist(next)
    this.transistorOn.clear()
    this.dirty = true
    this.notify()
  }

  setProbe(index: number | null) {
    if (index === this.board.probe) return
    this.setBoard({ ...this.board, probe: index })
  }

  place(x: number, y: number, cell: Cell) {
    const next = setCellAt(this.board, x, y, cell)
    if (next === this.board) return
    this.setBoard(next)
  }

  load(placed: Placed[]) {
    let board = makeBoard()
    for (const p of placed) board = setCellAt(board, p.x, p.y, { ...p.cell })
    this.setBoard(board)
  }

  erase(x: number, y: number) {
    const next = setCellAt(this.board, x, y, null)
    if (next === this.board) return
    this.setBoard(next)
  }

  updateCell(x: number, y: number, patch: Partial<Cell>) {
    if (x < 0 || y < 0 || x >= this.board.w || y >= this.board.h) return
    const index = y * this.board.w + x
    const cell = this.board.cells[index]
    if (!cell) return
    const cells = this.board.cells.slice()
    cells[index] = { ...cell, ...patch }
    this.setBoard({ ...this.board, cells })
  }

  toggleSwitch(x: number, y: number) {
    const cell = this.board.cells[y * this.board.w + x]
    if (!cell || cell.kind !== 'switch') return
    this.updateCell(x, y, { closed: !cell.closed })
  }

  repair() {
    let board = this.board
    let changed = false
    for (let i = 0; i < board.cells.length; i++) {
      const cell = board.cells[i]
      if (!cell) continue
      if (cell.burned || cell.theta || cell.over) {
        if (!changed) {
          board = { ...board, cells: board.cells.slice() }
          changed = true
        }
        board.cells[i] = { ...cell, burned: false, theta: 0, over: 0 }
      }
    }
    if (changed) this.setBoard(board)
  }

  private resistance(cell: Cell): number {
    switch (cell.kind) {
      case 'battery':
        return BATTERY_R
      case 'resistor':
        return Math.max(0.01, cell.value ?? 100)
      case 'switch':
        return cell.closed ? SWITCH_R_ON : SWITCH_R_OFF
      case 'lamp': {
        if (cell.burned) return 1e9
        const theta = Math.min(cell.theta ?? 0, 1.5)
        return LAMP_R_COLD + (LAMP_R_HOT - LAMP_R_COLD) * theta
      }
      default:
        return 0
    }
  }

  step(dt: number) {
    if (this.dirty) {
      this.netlist = buildNetlist(this.board)
      this.dirty = false
    }
    const nl = this.netlist
    const n = nl.nodeCount
    if (n === 0) {
      this.snapshot = this.emptySnapshot()
      return
    }

    const index = new Int32Array(n).fill(-1)
    let m = 0
    for (let i = 0; i < n; i++) if (i !== nl.ground) index[i] = m++

    const solve = (states: Map<number, boolean>): Float64Array => {
      const G = new Float64Array(m * m)
      const rhs = new Float64Array(m)

      const stamp = (a: number, b: number, g: number) => {
        const ia = index[a]
        const ib = index[b]
        if (ia >= 0) G[ia * m + ia] += g
        if (ib >= 0) G[ib * m + ib] += g
        if (ia >= 0 && ib >= 0) {
          G[ia * m + ib] -= g
          G[ib * m + ia] -= g
        }
      }

      const battery = nl.battery
      if (battery) {
        const g = 1 / BATTERY_R
        stamp(battery.a, battery.b, g)
        // Norton: fuente de corriente V/R inyectando en el terminal positivo.
        const I = BATTERY_V * g
        const ia = index[battery.a]
        const ib = index[battery.b]
        if (ia >= 0) rhs[ia] += I
        if (ib >= 0) rhs[ib] -= I
      }

      for (const el of nl.elements) {
        if (el.kind === 'battery') continue
        stamp(el.a, el.b, 1 / this.resistance(this.board.cells[el.cell]!))
      }

      for (const t of nl.transistors) {
        // La base no conduce en el modelo A, pero necesita una referencia
        // eléctrica para no dejar su red flotante.
        stamp(t.base, t.emitter, 1 / TRANSISTOR_BASE_R)
        const on = states.get(t.cell) ?? false
        stamp(t.collector, t.emitter, 1 / (on ? TRANSISTOR_R_ON : TRANSISTOR_R_OFF))
      }

      const solution = m > 0 ? solveLinear(G, rhs, m) : new Float64Array(0)
      const voltage = new Float64Array(n)
      for (let i = 0; i < n; i++) {
        const k = index[i]
        voltage[i] = k >= 0 ? solution[k] : 0
      }
      return voltage
    }

    const states = new Map(this.transistorOn)
    let voltage = solve(states)
    // Resolución iterativa del estado de los transistores. La histéresis
    // evita que una compuerta oscile alrededor del umbral.
    for (let iteration = 0; iteration < 12; iteration++) {
      let changed = false
      for (const t of nl.transistors) {
        const vbe = voltage[t.base] - voltage[t.emitter]
        const on = states.get(t.cell) ?? false
        let next = on
        if (!on && vbe >= TRANSISTOR_VTH_ON) next = true
        else if (on && vbe <= TRANSISTOR_VTH_OFF) next = false
        if (next !== on) {
          states.set(t.cell, next)
          changed = true
        }
      }
      if (!changed) break
      voltage = solve(states)
    }
    this.transistorOn = states

    const readouts: (Readout | null)[] = new Array(this.board.w * this.board.h).fill(null)
    const brightness: number[] = new Array(this.board.w * this.board.h).fill(0)

    for (let i = 0; i < this.board.cells.length; i++) {
      const cell = this.board.cells[i]
      if (!cell) continue
      const net = nl.netAt[i]
      const nodeVoltage = net >= 0 ? voltage[net] : 0
      readouts[i] = { net, nodeVoltage, voltage: 0, current: 0, power: 0 }
    }

    let batteryCurrent = 0
    let batteryPower = 0
    let peakCurrent = 0

    for (const el of nl.elements) {
      const vab = voltage[el.a] - voltage[el.b]
      let current: number
      if (el.kind === 'battery') {
        current = (BATTERY_V - vab) / BATTERY_R
        batteryCurrent = current
        batteryPower = current * vab
      } else {
        const r = this.resistance(this.board.cells[el.cell]!)
        current = vab / r
      }
      const power = Math.abs(vab * current)
      peakCurrent = Math.max(peakCurrent, Math.abs(current))

      const readout = readouts[el.cell]
      if (readout) {
        readout.voltage = vab
        readout.current = current
        readout.power = power
      }

      if (el.kind === 'lamp') {
        this.updateLamp(el.cell, power, dt)
        const cell = this.board.cells[el.cell]!
        brightness[el.cell] = cell.burned ? 0 : Math.min(1.2, cell.theta ?? 0)
      }
    }

    for (const t of nl.transistors) {
      const on = states.get(t.cell) ?? false
      const vbe = voltage[t.base] - voltage[t.emitter]
      const vce = voltage[t.collector] - voltage[t.emitter]
      const current = vce / (on ? TRANSISTOR_R_ON : TRANSISTOR_R_OFF)
      const power = Math.abs(vce * current)
      peakCurrent = Math.max(peakCurrent, Math.abs(current))
      const readout = readouts[t.cell]
      if (readout) {
        readout.voltage = vce
        readout.current = current
        readout.power = power
        readout.vbe = vbe
        readout.baseCurrent = 0
        readout.on = on
      }
    }

    this.snapshot = {
      nodes: n,
      readouts,
      batteryCurrent,
      batteryPower,
      hasBattery: Boolean(nl.battery),
      shortCircuit: Math.abs(batteryCurrent) > SHORT_CIRCUIT_A,
      brightness,
      peakCurrent,
      probeVoltage: this.probeVoltage(readouts),
    }
  }

  private probeVoltage(readouts: (Readout | null)[]): number | null {
    const probe = this.board.probe
    if (probe == null) return null
    return readouts[probe]?.nodeVoltage ?? null
  }

  private updateLamp(index: number, power: number, dt: number) {
    const cell = this.board.cells[index]
    if (!cell) return
    if (cell.burned) return
    const theta = cell.theta ?? 0
    const target = power / LAMP_P_RATED
    const next = Math.max(0, theta + (target - theta) * (dt / THERMAL_TAU))
    let over = cell.over ?? 0
    if (next > BURN_THETA) over += dt
    else over = Math.max(0, over - dt * 2)
    cell.theta = next
    cell.over = over
    if (over > BURN_TIME) {
      cell.burned = true
      this.burnCount++
    }
  }

  /** Lectura del voltaje de una celda, útil para el inspector. */
  readoutAt(x: number, y: number): Readout | null {
    if (x < 0 || y < 0 || x >= this.board.w || y >= this.board.h) return null
    return this.snapshot.readouts[y * this.board.w + x] ?? null
  }
}

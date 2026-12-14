import { describe, expect, it } from 'vitest'
import { Engine } from '../src/sim/engine'
import { buildNetlist } from '../src/sim/netlist'
import { emptyBoard, type Board, type Cell, type Kind } from '../src/sim/types'

const W = 12
const H = 9
const DT = 1 / 120

function put(board: Board, x: number, y: number, kind: Kind, extra: Partial<Cell> = {}) {
  board.cells[y * W + x] = { kind, rot: 0, ...extra }
}

/**
 * Pila en (2,4), carga en (6,2), transistor en (6,4).
 * La base se conecta al positivo cuando `baseOn` es true.
 */
function switchBoard(baseOn: boolean): Board {
  const board = emptyBoard(W, H)
  put(board, 2, 4, 'battery', { rot: 1 })
  put(board, 6, 2, 'resistor', { rot: 1, value: 100 })
  put(board, 6, 4, 'transistor', { rot: 0 })

  // Positivo de la pila hasta la carga.
  for (const [x, y] of [
    [2, 3],
    [2, 2],
    [2, 1],
    [3, 1],
    [4, 1],
    [5, 1],
    [6, 1],
  ]) {
    put(board, x, y, 'wire')
  }

  // Carga hasta colector y retorno por el emisor.
  put(board, 6, 3, 'wire')
  for (const [x, y] of [
    [2, 5],
    [2, 6],
    [3, 6],
    [4, 6],
    [5, 6],
    [6, 6],
    [6, 5],
  ]) {
    put(board, x, y, 'wire')
  }

  if (baseOn) {
    for (const [x, y] of [
      [3, 3],
      [3, 4],
      [4, 4],
      [5, 4],
    ]) {
      put(board, x, y, 'wire')
    }
  }
  return board
}

function step(engine: Engine, seconds: number) {
  const steps = Math.round(seconds / DT)
  for (let i = 0; i < steps; i++) engine.step(DT)
}

describe('transistor de tres terminales', () => {
  it('coloca base, colector y emisor en lados distintos', () => {
    const board = emptyBoard(W, H)
    put(board, 5, 4, 'transistor', { rot: 0 })
    put(board, 4, 4, 'wire')
    put(board, 5, 3, 'wire')
    put(board, 5, 5, 'wire')
    const nl = buildNetlist(board)
    expect(nl.transistors).toHaveLength(1)
    const transistor = nl.transistors[0]
    const baseNet = nl.netAt[4 * W + 4]
    const collectorNet = nl.netAt[3 * W + 5]
    const emitterNet = nl.netAt[5 * W + 5]
    expect(transistor.base).toBe(baseNet)
    expect(transistor.collector).toBe(collectorNet)
    expect(transistor.emitter).toBe(emitterNet)
    expect(new Set([transistor.base, transistor.collector, transistor.emitter]).size).toBe(3)
  })

  it('gira base al lado superior y colector/emisor al eje horizontal', () => {
    const board = emptyBoard(W, H)
    put(board, 5, 4, 'transistor', { rot: 1 })
    put(board, 5, 3, 'wire')
    put(board, 6, 4, 'wire')
    put(board, 4, 4, 'wire')
    const nl = buildNetlist(board)
    const transistor = nl.transistors[0]
    expect(transistor.base).toBe(nl.netAt[3 * W + 5])
    expect(transistor.collector).toBe(nl.netAt[4 * W + 6])
    expect(transistor.emitter).toBe(nl.netAt[4 * W + 4])
  })

  it('conduce la carga cuando la base recibe tensión', () => {
    const engine = new Engine(switchBoard(true))
    engine.step(DT)
    step(engine, 0.15)
    const readout = engine.snapshot.readouts[4 * W + 6]
    expect(readout?.on).toBe(true)
    expect(readout?.vbe).toBeGreaterThan(1)
    expect(readout?.baseCurrent).toBe(0)
    expect(Math.abs(engine.snapshot.readouts[2 * W + 6]?.current ?? 0)).toBeGreaterThan(0.05)
  })

  it('corta la carga cuando la base queda desconectada', () => {
    const engine = new Engine(switchBoard(false))
    engine.step(DT)
    step(engine, 0.15)
    const readout = engine.snapshot.readouts[4 * W + 6]
    expect(readout?.on).toBe(false)
    expect(readout?.vbe).toBeCloseTo(0, 3)
    expect(Math.abs(engine.snapshot.readouts[2 * W + 6]?.current ?? 0)).toBeLessThan(1e-5)
  })
})

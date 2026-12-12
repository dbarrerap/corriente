import { describe, expect, it } from 'vitest'
import { Engine, makeBoard } from '../src/sim/engine'
import { buildNetlist } from '../src/sim/netlist'
import { solveLinear } from '../src/sim/solver'
import { emptyBoard, type Board, type Cell, type Kind } from '../src/sim/types'

const W = 12
const H = 9

function loopBoard(): Board {
  const board = emptyBoard(W, H)
  for (let x = 2; x <= 8; x++) {
    board.cells[2 * W + x] = { kind: 'wire', rot: 0 }
    board.cells[6 * W + x] = { kind: 'wire', rot: 0 }
  }
  for (let y = 2; y <= 6; y++) {
    board.cells[y * W + 2] = { kind: 'wire', rot: 0 }
    board.cells[y * W + 8] = { kind: 'wire', rot: 0 }
  }
  return board
}

function put(board: Board, x: number, y: number, kind: Kind, extra: Partial<Cell> = {}) {
  board.cells[y * W + x] = { kind, rot: 0, ...extra }
}

function batteryLoop(): Board {
  const board = loopBoard()
  put(board, 2, 4, 'battery', { rot: 1 })
  return board
}

function run(engine: Engine, seconds: number) {
  const dt = 1 / 120
  const steps = Math.round(seconds / dt)
  for (let i = 0; i < steps; i++) engine.step(dt)
}

describe('tablero por defecto', () => {
  it('mide 15×15 y arranca vacío', () => {
    const board = makeBoard()
    expect(board.w).toBe(15)
    expect(board.h).toBe(15)
    expect(board.cells).toHaveLength(225)
    expect(board.cells.every((cell) => cell === null)).toBe(true)
  })
})

describe('solver lineal', () => {  it('resuelve un sistema lineal conocido', () => {
    const G = new Float64Array([1, -0.5, -0.5, 1.5])
    const b = new Float64Array([2, 1])
    const v = solveLinear(G, b, 2)
    expect(v[0]).toBeCloseTo(2.8, 6)
    expect(v[1]).toBeCloseTo(1.6, 6)
  })

  it('no explota con una matriz singular', () => {
    const G = new Float64Array([0, 0, 0, 0])
    const v = solveLinear(G, new Float64Array([1, 2]), 2)
    expect(Array.from(v)).toEqual([0, 0])
  })
})

describe('netlist', () => {
  it('encuentra la pila y separa sus dos terminales', () => {
    const board = batteryLoop()
    put(board, 5, 2, 'resistor', { value: 20 })
    put(board, 5, 6, 'lamp')
    const nl = buildNetlist(board)
    expect(nl.battery).not.toBeNull()
    expect(nl.battery!.a).not.toBe(nl.battery!.b)
    expect(nl.nodeCount).toBeGreaterThan(1)
    expect(nl.ground).toBe(nl.battery!.b)
  })

  it('un cable suelto no conecta con un lado sin terminal', () => {
    const board = emptyBoard(W, H)
    put(board, 4, 4, 'battery', { rot: 0 })
    board.cells[3 * W + 4] = { kind: 'wire', rot: 0 } // arriba, sin terminal
    const nl = buildNetlist(board)
    const wireNet = nl.netAt[3 * W + 4]
    expect(wireNet).toBeGreaterThanOrEqual(0)
    expect(wireNet).not.toBe(nl.battery!.a)
    expect(wireNet).not.toBe(nl.battery!.b)
  })
})

describe('motor', () => {
  it('la lámpara converge al brillo nominal con la resistencia correcta', () => {
    const board = batteryLoop()
    put(board, 5, 2, 'resistor', { value: 20 })
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    run(engine, 1.5)

    expect(engine.snapshot.batteryCurrent).toBeCloseTo(0.3, 2)
    expect(engine.snapshot.brightness[6 * W + 5]).toBeGreaterThan(0.75)
    expect(engine.snapshot.brightness[6 * W + 5]).toBeLessThan(1.15)
    expect(board.cells[6 * W + 5]!.burned).toBeFalsy()
  })

  it('sin resistencia la lámpara se funde', () => {
    const board = batteryLoop()
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    run(engine, 2)
    expect(board.cells[6 * W + 5]!.burned).toBe(true)
    expect(engine.snapshot.brightness[6 * W + 5]).toBe(0)
  })

  it('la corriente de la pila es la esperada en régimen permanente', () => {
    const board = batteryLoop()
    put(board, 5, 2, 'resistor', { value: 100 })
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    run(engine, 2)
    // Con 100 Ω la lámpara queda por debajo de su potencia nominal, así que
    // su resistencia se estabiliza entre la fría (2 Ω) y la caliente (10 Ω).
    const current = engine.snapshot.batteryCurrent
    expect(current).toBeGreaterThan(0.08)
    expect(current).toBeLessThan(0.09)
    run(engine, 2)
    expect(engine.snapshot.batteryCurrent).toBeCloseTo(current, 4)
  })

  it('el interruptor abierto corta la corriente', () => {
    const board = batteryLoop()
    put(board, 5, 2, 'switch', { closed: false })
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    run(engine, 0.5)
    expect(Math.abs(engine.snapshot.batteryCurrent)).toBeLessThan(1e-4)
    expect(engine.snapshot.brightness[6 * W + 5]).toBeLessThan(0.02)
  })

  it('el interruptor cerrado deja pasar la corriente', () => {
    const board = batteryLoop()
    put(board, 5, 2, 'switch', { closed: true })
    put(board, 5, 6, 'resistor', { value: 470 })
    put(board, 6, 6, 'lamp')
    const engine = new Engine(board)
    run(engine, 1)
    expect(Math.abs(engine.snapshot.batteryCurrent)).toBeGreaterThan(0.005)
  })

  it('cada componente reporta su propia caída de tensión', () => {
    const board = batteryLoop()
    put(board, 5, 2, 'resistor', { value: 20 })
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    run(engine, 2)
    const lamp = engine.snapshot.readouts[6 * W + 5]!
    const resistor = engine.snapshot.readouts[2 * W + 5]!
    expect(Math.abs(lamp.voltage)).toBeGreaterThan(2.8)
    expect(Math.abs(lamp.voltage)).toBeLessThan(3.2)
    expect(Math.abs(resistor.voltage)).toBeGreaterThan(5.7)
    expect(Math.abs(resistor.voltage)).toBeLessThan(6.2)
  })

  it('la sonda lee la tensión del nodo, no una caída de componente', () => {
    const board = batteryLoop()
    put(board, 3, 2, 'resistor', { value: 220 })
    put(board, 7, 2, 'resistor', { value: 100 })
    board.probe = 2 * W + 5
    const engine = new Engine(board)
    run(engine, 0.3)
    expect(engine.snapshot.probeVoltage).not.toBeNull()
    expect(engine.snapshot.probeVoltage!).toBeGreaterThan(2.7)
    expect(engine.snapshot.probeVoltage!).toBeLessThan(2.95)
    // El mismo nodo también está disponible como nodeVoltage del cable.
    const wire = engine.snapshot.readouts[2 * W + 5]!
    expect(wire.nodeVoltage).toBeCloseTo(engine.snapshot.probeVoltage!, 6)
  })

  it('la sonda se retira si su cable desaparece', () => {
    const board = batteryLoop()
    board.probe = 2 * W + 5
    const engine = new Engine(board)
    run(engine, 0.1)
    expect(engine.snapshot.probeVoltage).not.toBeNull()
    engine.erase(5, 2)
    run(engine, 0.1)
    expect(engine.board.probe).toBeNull()
    expect(engine.snapshot.probeVoltage).toBeNull()
  })

  it('detecta el cortocircuito', () => {
    const board = batteryLoop()
    const engine = new Engine(board)
    run(engine, 0.2)
    expect(engine.snapshot.shortCircuit).toBe(true)
  })

  it('la reparación devuelve la lámpara fundida', () => {
    const board = batteryLoop()
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    run(engine, 2)
    expect(board.cells[6 * W + 5]!.burned).toBe(true)
    engine.repair()
    expect(engine.board.cells[6 * W + 5]!.burned).toBe(false)
  })
})

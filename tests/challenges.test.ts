import { describe, expect, it } from 'vitest'
import { Engine } from '../src/sim/engine'
import { CHALLENGES, freshRuntime, type ChallengeRuntime } from '../src/game/challenges'
import { emptyBoard, type Board, type Cell, type Kind } from '../src/sim/types'

const W = 12
const H = 9
const DT = 1 / 120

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

function parallelBoard(): Board {
  const board = emptyBoard(W, H)
  for (let x = 2; x <= 8; x++) {
    board.cells[2 * W + x] = { kind: 'wire', rot: 0 }
    board.cells[6 * W + x] = { kind: 'wire', rot: 0 }
  }
  for (let y = 2; y <= 6; y++) {
    board.cells[y * W + 2] = { kind: 'wire', rot: 0 }
  }
  put(board, 2, 4, 'battery', { rot: 1 })
  return board
}

interface Outcome {
  ok: boolean
  progress: number
}

function run(engine: Engine, seconds: number, challenge: number, st: ChallengeRuntime): Outcome {
  const checker = CHALLENGES[challenge]
  let outcome: Outcome = { ok: false, progress: 0 }
  const steps = Math.round(seconds / DT)
  for (let i = 0; i < steps; i++) {
    engine.step(DT)
    outcome = checker.check(engine.board, engine.snapshot, DT, st)
    if (outcome.ok) break
  }
  return outcome
}

describe('los retos son resolubles', () => {
  it('reto 1: basta con cerrar el circuito', () => {
    const board = batteryLoop()
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    const outcome = run(engine, 0.3, 0, freshRuntime())
    expect(outcome.ok).toBe(true)
  })

  it('reto 2: 20 Ω en serie mantienen la lámpara sana', () => {
    const board = batteryLoop()
    put(board, 5, 2, 'resistor', { value: 20 })
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    const outcome = run(engine, 2.5, 1, freshRuntime())
    expect(outcome.ok).toBe(true)
    expect(engine.board.cells[6 * W + 5]!.burned).toBeFalsy()
  })

  it('reto 2: sin resistencia la lámpara se funde y no se supera', () => {
    const board = batteryLoop()
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    const outcome = run(engine, 2, 1, freshRuntime())
    expect(outcome.ok).toBe(false)
    expect(engine.board.cells[6 * W + 5]!.burned).toBe(true)
  })

  it('reto 3: dos lámparas en serie con 10 Ω', () => {
    const board = batteryLoop()
    put(board, 4, 2, 'lamp')
    put(board, 5, 2, 'lamp')
    put(board, 6, 2, 'resistor', { value: 10 })
    const engine = new Engine(board)
    const outcome = run(engine, 3, 2, freshRuntime())
    expect(outcome.ok).toBe(true)
    expect(Math.abs(engine.snapshot.batteryCurrent)).toBeLessThanOrEqual(0.5)
    expect(engine.board.cells[2 * W + 4]!.burned).toBeFalsy()
    expect(engine.board.cells[2 * W + 5]!.burned).toBeFalsy()
  })

  it('reto 4: el interruptor enciende y apaga sin fundir', () => {
    const board = batteryLoop()
    put(board, 5, 2, 'resistor', { value: 20 })
    put(board, 6, 2, 'switch', { closed: true })
    put(board, 5, 6, 'lamp')
    const engine = new Engine(board)
    const st = freshRuntime()
    run(engine, 1.5, 3, st)
    engine.updateCell(6, 2, { closed: false })
    const outcome = run(engine, 1.5, 3, st)
    expect(outcome.ok).toBe(true)
  })

  it('reto 5: dos lámparas en ramas paralelas suman corriente', () => {
    const board = parallelBoard()
    for (const x of [5, 7]) {
      put(board, x, 3, 'resistor', { rot: 1, value: 20 })
      put(board, x, 4, 'lamp', { rot: 1 })
      put(board, x, 5, 'wire')
    }
    const engine = new Engine(board)
    const outcome = run(engine, 2, 4, freshRuntime())
    const current = Math.abs(engine.snapshot.batteryCurrent)
    expect(outcome.ok).toBe(true)
    expect(current).toBeGreaterThanOrEqual(0.5)
    expect(current).toBeLessThanOrEqual(1)
    expect(engine.board.cells[4 * W + 5]!.burned).toBeFalsy()
    expect(engine.board.cells[4 * W + 7]!.burned).toBeFalsy()
  })

  it('reto 6: abrir el interruptor solo apaga su rama', () => {
    const board = parallelBoard()
    put(board, 5, 3, 'resistor', { rot: 1, value: 20 })
    put(board, 5, 4, 'lamp', { rot: 1 })
    put(board, 5, 5, 'switch', { rot: 1, closed: true })
    put(board, 7, 3, 'resistor', { rot: 1, value: 20 })
    put(board, 7, 4, 'lamp', { rot: 1 })
    put(board, 7, 5, 'wire')
    const engine = new Engine(board)
    const st = freshRuntime()
    run(engine, 1.5, 5, st)
    engine.updateCell(5, 5, { closed: false })
    const outcome = run(engine, 1.5, 5, st)
    expect(outcome.ok).toBe(true)
    expect(engine.snapshot.brightness[4 * W + 5]).toBeLessThan(0.12)
    expect(engine.snapshot.brightness[4 * W + 7]).toBeGreaterThan(0.5)
  })

  it('reto 7: dos niveles de luz con dos resistencias iguales', () => {
    const board = batteryLoop()
    put(board, 4, 2, 'resistor', { value: 20 })
    put(board, 6, 2, 'switch', { closed: true })
    put(board, 6, 3, 'resistor', { value: 20 })
    board.cells[3 * W + 5] = { kind: 'wire', rot: 0 }
    board.cells[3 * W + 7] = { kind: 'wire', rot: 0 }
    put(board, 5, 6, 'lamp')

    const engine = new Engine(board)
    const st = freshRuntime()
    run(engine, 2, 6, st)
    const bright = engine.snapshot.brightness[6 * W + 5]

    engine.updateCell(6, 2, { closed: false })
    const outcome = run(engine, 2.5, 6, st)
    const dim = engine.snapshot.brightness[6 * W + 5]

    expect(bright).toBeGreaterThan(0.75)
    expect(dim).toBeGreaterThan(0.12)
    expect(dim).toBeLessThan(0.55)
    expect(outcome.ok).toBe(true)
  })

  it('reto 8: 220 Ω / 100 Ω dan 2,8 V con poca corriente', () => {
    const board = batteryLoop()
    put(board, 3, 2, 'resistor', { value: 220 })
    put(board, 7, 2, 'resistor', { value: 100 })
    board.probe = 2 * W + 5
    const engine = new Engine(board)
    const outcome = run(engine, 1.5, 7, freshRuntime())
    expect(outcome.ok).toBe(true)
    expect(Math.abs(engine.snapshot.batteryCurrent)).toBeLessThanOrEqual(0.05)
  })

  it('reto 8: 470 Ω / 220 Ω también valen', () => {
    const board = batteryLoop()
    put(board, 3, 2, 'resistor', { value: 470 })
    put(board, 7, 2, 'resistor', { value: 220 })
    board.probe = 2 * W + 5
    const engine = new Engine(board)
    const outcome = run(engine, 1.5, 7, freshRuntime())
    expect(outcome.ok).toBe(true)
  })

  it('reto 8: 20 Ω / 10 Ω dan la tensión pero consumen demasiado', () => {
    const board = batteryLoop()
    put(board, 3, 2, 'resistor', { value: 20 })
    put(board, 7, 2, 'resistor', { value: 10 })
    board.probe = 2 * W + 5
    const engine = new Engine(board)
    const outcome = run(engine, 1.5, 7, freshRuntime())
    expect(outcome.ok).toBe(false)
    const v = engine.snapshot.probeVoltage!
    expect(v).toBeGreaterThan(2.7)
    expect(v).toBeLessThan(3.3)
    expect(Math.abs(engine.snapshot.batteryCurrent)).toBeGreaterThan(0.05)
  })

  it('reto 8: sin sonda no se completa', () => {
    const board = batteryLoop()
    put(board, 3, 2, 'resistor', { value: 220 })
    put(board, 7, 2, 'resistor', { value: 100 })
    const engine = new Engine(board)
    const outcome = run(engine, 1.5, 7, freshRuntime())
    expect(outcome.ok).toBe(false)
  })
})

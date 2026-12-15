import { describe, expect, it } from 'vitest'
import { Engine } from '../src/sim/engine'
import { CHALLENGES_ERA1, freshRuntime } from '../src/game/challenges'
import { emptyBoard, type Board, type Cell, type Kind } from '../src/sim/types'

const W = 12
const H = 9
const DT = 1 / 120

function put(board: Board, x: number, y: number, kind: Kind, extra: Partial<Cell> = {}) {
  board.cells[y * W + x] = { kind, rot: 0, ...extra }
}

function grifoBoard(): Board {
  const board = emptyBoard(W, H)
  put(board, 2, 4, 'battery', { rot: 1 })
  put(board, 7, 2, 'resistor', { rot: 1, value: 10 })
  put(board, 7, 3, 'lamp', { rot: 1 })
  put(board, 7, 5, 'transistor', { rot: 0 })
  put(board, 5, 5, 'switch', { closed: true })
  for (const [x, y] of [
    [2, 3],
    [2, 2],
    [2, 1],
    [3, 1],
    [4, 1],
    [5, 1],
    [6, 1],
    [7, 1],
    [3, 2],
    [4, 2],
    [4, 3],
    [4, 4],
    [4, 5],
    [6, 5],
    [7, 4],
    [2, 5],
    [2, 6],
    [2, 7],
    [3, 7],
    [4, 7],
    [5, 7],
    [6, 7],
    [7, 7],
    [7, 6],
  ]) {
    put(board, x, y, 'wire')
  }
  return board
}

describe('era 1: el grifo', () => {
  it('el transistor enciende y apaga la lámpara con el interruptor', () => {
    const challenge = CHALLENGES_ERA1[0]
    const engine = new Engine(grifoBoard())
    const runtime = freshRuntime()

    let outcome = { ok: false, progress: 0 }
    for (let i = 0; i < Math.round(0.4 / DT); i++) {
      engine.step(DT)
      outcome = challenge.check(engine.board, engine.snapshot, DT, runtime)
    }
    expect(runtime.seenBright).toBe(true)

    engine.toggleSwitch(5, 5)
    for (let i = 0; i < Math.round(0.7 / DT); i++) {
      engine.step(DT)
      outcome = challenge.check(engine.board, engine.snapshot, DT, runtime)
    }
    expect(runtime.seenOff).toBe(true)
    expect(outcome.ok).toBe(true)
  })

  it('sin interruptor no se completa el reto', () => {
    const challenge = CHALLENGES_ERA1[0]
    const engine = new Engine(grifoBoard())
    engine.erase(5, 5)
    const runtime = freshRuntime()
    for (let i = 0; i < Math.round(0.4 / DT); i++) {
      engine.step(DT)
      challenge.check(engine.board, engine.snapshot, DT, runtime)
    }
    expect(runtime.seenBright).toBe(false)
  })
})

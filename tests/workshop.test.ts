import { describe, expect, it } from 'vitest'
import {
  CHALLENGE_REWARDS,
  PATENT_THRESHOLD,
  accrue,
  buyUpgrade,
  canBuyUpgrade,
  claimReward,
  createWorkshop,
  lampPowers,
  nextUpgradeCost,
  parseWorkshop,
  patentAvailable,
  patentBonus,
  patentsEarned,
  prestige,
  productionMultiplier,
  productionRate,
  productionRateFor,
  sanitizeBoard,
  serializeWorkshop,
  upgradeLevel,
} from '../src/game/workshop'
import { emptyBoard, setCellAt } from '../src/sim/types'
import type { Snapshot } from '../src/sim/types'
import { BOARD_H, BOARD_W } from '../src/sim/engine'

function snapshotWithPowers(powers: Record<number, number>, size = 16): Snapshot {
  const readouts = new Array(size).fill(null)
  for (const [index, power] of Object.entries(powers)) {
    readouts[Number(index)] = { net: 0, nodeVoltage: 0, voltage: 0, current: 0, power }
  }
  return {
    nodes: 1,
    readouts,
    batteryCurrent: 0,
    batteryPower: 0,
    hasBattery: true,
    shortCircuit: false,
    brightness: new Array(size).fill(0),
    peakCurrent: 0,
    probeVoltage: null,
  }
}

function boardWithLamp(extra?: { burned?: boolean }) {
  let board = emptyBoard(4, 4)
  board = setCellAt(board, 1, 1, { kind: 'lamp', rot: 0, ...extra })
  return board
}

describe('taller incremental', () => {
  it('nace vacío y sin producción', () => {
    const workshop = createWorkshop()
    expect(workshop.chispas).toBe(0)
    expect(workshop.patents).toBe(0)
    expect(workshop.claimed).toHaveLength(0)
    expect(workshop.board.cells.every((cell) => cell === null)).toBe(true)
    expect(productionMultiplier(workshop)).toBe(1)
  })

  it('una lámpara a nominal produce 1 chispa por segundo', () => {
    const workshop = createWorkshop()
    expect(productionRate([0.9], workshop)).toBeCloseTo(1)
    expect(productionRate([0.45], workshop)).toBeCloseTo(0.5)
    expect(productionRate([1.8], workshop)).toBeCloseTo(1)
    expect(productionRate([0.9, 0.9], workshop)).toBeCloseTo(2)
    expect(productionRate([], workshop)).toBe(0)
  })

  it('las lámparas fundidas no producen', () => {
    const board = boardWithLamp({ burned: true })
    const snapshot = snapshotWithPowers({ 5: 0.9 })
    expect(lampPowers(board, snapshot)).toEqual([])
    expect(productionRateFor(board, snapshot, createWorkshop())).toBe(0)
  })

  it('acumula producción sin bajar al comprar', () => {
    let workshop = createWorkshop()
    workshop = accrue(workshop, 2, 1.5)
    expect(workshop.chispas).toBeCloseTo(3)
    expect(workshop.runEarned).toBeCloseTo(3)

    workshop = accrue(workshop, 0, 5)
    expect(workshop.chispas).toBeCloseTo(3)
    expect(accrue(workshop, 1, 0)).toBe(workshop)
  })

  it('recuerda el modo y la patente sobrevive a la serialización', () => {
    const workshop = {
      ...createWorkshop(undefined, 'workshop'),
      runEarned: PATENT_THRESHOLD,
      patents: 1,
    }
    const parsed = parseWorkshop(serializeWorkshop(workshop))
    expect(parsed!.mode).toBe('workshop')
    expect(patentBonus(parsed!)).toBeCloseTo(1.2)

    const legacy = parseWorkshop(
      JSON.stringify({
        version: 1,
        chispas: 0,
        runEarned: 0,
        patents: 0,
        upgrades: {},
        claimed: [],
        board: { w: 2, h: 2, cells: new Array(4).fill(null), probe: null },
      }),
    )
    expect(legacy!.mode).toBe('challenges')
  })

  it('calcula la producción a partir del tablero y el snapshot', () => {
    const board = boardWithLamp()
    const snapshot = snapshotWithPowers({ 5: 0.9 })
    expect(lampPowers(board, snapshot)).toEqual([0.9])
    expect(productionRateFor(board, snapshot, createWorkshop())).toBeCloseTo(1)
  })

  it('compra mejoras y multiplica la producción', () => {
    let workshop = { ...createWorkshop(), chispas: 100 }
    expect(nextUpgradeCost(workshop, 'filament')).toBe(15)
    expect(canBuyUpgrade(workshop, 'filament')).toBe(true)

    workshop = buyUpgrade(workshop, 'filament')
    expect(workshop.chispas).toBe(85)
    expect(upgradeLevel(workshop, 'filament')).toBe(1)
    expect(productionMultiplier(workshop)).toBeCloseTo(1.25)
    expect(productionRate([0.9], workshop)).toBeCloseTo(1.25)

    workshop = buyUpgrade(workshop, 'filament')
    expect(upgradeLevel(workshop, 'filament')).toBe(2)
    expect(productionMultiplier(workshop)).toBeCloseTo(1.25 * 1.25)
  })

  it('no compra sin chispas ni por encima del máximo', () => {
    const poor = createWorkshop()
    expect(canBuyUpgrade(poor, 'filament')).toBe(false)
    expect(buyUpgrade(poor, 'filament')).toBe(poor)

    let rich = { ...createWorkshop(), chispas: 10000 }
    for (let i = 0; i < 3; i++) rich = buyUpgrade(rich, 'filament')
    expect(upgradeLevel(rich, 'filament')).toBe(3)
    expect(nextUpgradeCost(rich, 'filament')).toBeNull()
    expect(buyUpgrade(rich, 'filament')).toBe(rich)
  })

  it('acumula mejoras de varias líneas', () => {
    let workshop = { ...createWorkshop(), chispas: 1000 }
    workshop = buyUpgrade(workshop, 'filament')
    workshop = buyUpgrade(workshop, 'reflector')
    expect(productionMultiplier(workshop)).toBeCloseTo(1.25 * 1.15)
  })

  it('solo permite patentar cuando hay 300 chispas producidas', () => {
    const workshop = createWorkshop()
    expect(patentAvailable(workshop)).toBe(false)
    expect(patentsEarned({ ...workshop, runEarned: PATENT_THRESHOLD - 1 })).toBe(0)
    expect(patentsEarned({ ...workshop, runEarned: PATENT_THRESHOLD })).toBe(1)
    expect(patentsEarned({ ...workshop, runEarned: 650 })).toBe(2)
  })

  it('patentar reinicia la run, conserva el tablero y da bonus permanente', () => {
    let workshop = { ...createWorkshop(), chispas: 80, runEarned: 300 }
    workshop = buyUpgrade(workshop, 'filament')
    const board = boardWithLamp()
    workshop = { ...workshop, board }

    const next = prestige(workshop)
    expect(next.chispas).toBe(0)
    expect(next.runEarned).toBe(0)
    expect(next.patents).toBe(1)
    expect(next.upgrades).toEqual({})
    expect(next.board).toBe(board)
    expect(patentBonus(next)).toBeCloseTo(1.2)
    expect(productionRate([0.9], next)).toBeCloseTo(1.2)
  })

  it('no patenta si no hay nada producido', () => {
    const workshop = createWorkshop()
    expect(prestige(workshop)).toBe(workshop)
  })

  it('cobra la recompensa de un reto una sola vez', () => {
    let workshop = createWorkshop()
    const reward = CHALLENGE_REWARDS['no-la-quemes']!
    expect(reward).toBeGreaterThan(0)

    workshop = claimReward(workshop, 'no-la-quemes')
    expect(workshop.chispas).toBe(reward)
    expect(workshop.claimed).toContain('no-la-quemes')

    const again = claimReward(workshop, 'no-la-quemes')
    expect(again).toBe(workshop)
    expect(again.chispas).toBe(reward)
  })

  it('guarda y recupera el taller sin estado térmico', () => {
    const board = setCellAt(
      setCellAt(emptyBoard(4, 4), 1, 1, {
        kind: 'lamp',
        rot: 0,
        theta: 1.4,
        over: 0.2,
        burned: true,
      }),
      2,
      1,
      { kind: 'resistor', rot: 0, value: 20 },
    )
    const workshop = {
      ...createWorkshop(board),
      chispas: 42.5,
      runEarned: 310,
      patents: 2,
      upgrades: { filament: 2, reflector: 1 },
      claimed: ['primer-contacto'],
    }

    const parsed = parseWorkshop(serializeWorkshop(workshop))
    expect(parsed).not.toBeNull()
    expect(parsed!.chispas).toBe(42.5)
    expect(parsed!.patents).toBe(2)
    expect(parsed!.upgrades).toEqual({ filament: 2, reflector: 1 })
    expect(parsed!.claimed).toEqual(['primer-contacto'])

    const lamp = parsed!.board.cells[5]!
    expect(lamp.kind).toBe('lamp')
    expect(lamp.burned).toBeUndefined()
    expect(lamp.theta).toBeUndefined()
    expect(parsed!.board.cells[6]).toMatchObject({ kind: 'resistor', value: 20 })
  })

  it('rechaza datos corruptos y limpia tableros inválidos', () => {
    expect(parseWorkshop(null)).toBeNull()
    expect(parseWorkshop('{mal}')).toBeNull()
    expect(parseWorkshop('{"version":1}')).toBeNull()
    expect(parseWorkshop('{"version":99}')).toBeNull()

    const invalid = { w: 4, h: 4, cells: [], probe: 99 } as never
    const clean = sanitizeBoard(invalid)
    expect(clean.cells).toHaveLength(clean.w * clean.h)
    expect(clean.probe).toBeNull()
  })

  it('migra un tablero antiguo 26×15 al 15×15 trasladando el circuito', () => {
    let old = emptyBoard(26, 15)
    old = setCellAt(old, 3, 10, { kind: 'wire', rot: 0 })
    old = setCellAt(old, 4, 10, { kind: 'lamp', rot: 0 })
    const withProbe = { ...old, probe: 10 * 26 + 3 }

    const clean = sanitizeBoard(withProbe)

    expect(clean.w).toBe(BOARD_W)
    expect(clean.h).toBe(BOARD_H)
    // El contenido cabe sin desplazarse y no pierde la conexión.
    expect(clean.cells[10 * BOARD_W + 3]).toMatchObject({ kind: 'wire' })
    expect(clean.cells[10 * BOARD_W + 4]).toMatchObject({ kind: 'lamp' })
    expect(clean.probe).toBe(10 * BOARD_W + 3)
  })

  it('migra un tablero 17×10 al 15×15 sin tocar el contenido', () => {
    let old = emptyBoard(17, 10)
    old = setCellAt(old, 3, 7, { kind: 'wire', rot: 0 })
    old = setCellAt(old, 4, 7, { kind: 'resistor', rot: 0, value: 20 })

    const clean = sanitizeBoard(old)

    expect(clean.w).toBe(BOARD_W)
    expect(clean.h).toBe(BOARD_H)
    expect(clean.cells[7 * BOARD_W + 3]).toMatchObject({ kind: 'wire' })
    expect(clean.cells[7 * BOARD_W + 4]).toMatchObject({ kind: 'resistor', value: 20 })
  })

  it('recorta niveles fuera de rango al cargar', () => {
    const parsed = parseWorkshop(
      JSON.stringify({
        version: 1,
        chispas: 10,
        runEarned: 20,
        patents: 1,
        upgrades: { filament: 99, reflector: -3 },
        claimed: ['x', 3],
        board: { w: 2, h: 2, cells: new Array(4).fill(null), probe: null },
      }),
    )
    expect(parsed!.upgrades.filament).toBe(3)
    expect(parsed!.upgrades.reflector).toBe(0)
    expect(parsed!.claimed).toEqual(['x'])
  })
})

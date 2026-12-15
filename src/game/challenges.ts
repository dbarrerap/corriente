/**
 * Los seis retos de la era 0. Cada reto es un predicado objetivo sobre el
 * estado simulado: no hay "soluciones" rígidas, solo comportamientos exigidos.
 */

import type { Board, Kind, Placed, Snapshot } from '../sim/types'

export interface ChallengeRuntime {
  hold: number
  seenOn: boolean
  seenOff: boolean
  seenBright: boolean
  seenDim: boolean
}

export const freshRuntime = (): ChallengeRuntime => ({
  hold: 0,
  seenOn: false,
  seenOff: false,
  seenBright: false,
  seenDim: false,
})

export interface ChallengeResult {
  ok: boolean
  /** 0..1, para la barra de estabilidad. */
  progress: number
}

/** Los componentes colocables más la sonda de medida. */
export type ChallengeTool = Kind | 'probe'

export interface Challenge {
  id: string
  title: string
  tagline: string
  brief: string
  objective: string
  hint: string
  hintDiagram?: string
  hintDetail?: string
  specs: string[]
  tools: ChallengeTool[]
  start?: Placed[]
  successNote?: string
  /** Si existe, el reto exige una lectura de sonda dentro de esta ventana. */
  probe?: { min: number; max: number }
  /** Límite opcional de corriente de la pila para retos con sonda. */
  maxCurrent?: number
  check(board: Board, snap: Snapshot, dt: number, st: ChallengeRuntime): ChallengeResult
}

const lamps = (board: Board, snap: Snapshot) =>
  board.cells.flatMap((cell, index) =>
    cell?.kind === 'lamp'
      ? [{ index, brightness: cell.burned ? 0 : snap.brightness[index], burned: Boolean(cell.burned) }]
      : [],
  )

const switches = (board: Board) =>
  board.cells.filter((cell): cell is NonNullable<typeof cell> => cell?.kind === 'switch')

const hold = (
  st: ChallengeRuntime,
  dt: number,
  need: number,
  condition: boolean,
): ChallengeResult => {
  st.hold = condition ? Math.min(need, st.hold + dt) : Math.max(0, st.hold - dt * 2.5)
  return { ok: st.hold >= need, progress: st.hold / need }
}

const anySwitchClosed = (board: Board, snap: Snapshot) => {
  const list = switches(board)
  if (list.length === 0) return null
  return list.some((s) => s.closed) && lamps(board, snap).some((l) => l.brightness > 0.5)
}

const anySwitchOpen = (board: Board, snap: Snapshot) => {
  const list = switches(board)
  if (list.length === 0) return null
  return list.some((s) => !s.closed) && lamps(board, snap).every((l) => l.brightness < 0.12)
}

const BRIGHT = 0.55
const DIM_MIN = 0.12
const DIM_MAX = 0.55

export const CHALLENGES: Challenge[] = [
  {
    id: 'primer-contacto',
    title: 'Primer contacto',
    tagline: 'Cierra el circuito',
    brief:
      'Una pila, un cable, una lámpara. Nada más. Cierra el camino y haz que la lámpara emita luz.',
    objective: 'Que la lámpara brille, aunque sea un instante.',
    hint: 'El camino debe ir del terminal positivo de la pila a la lámpara y volver al negativo. Sin huecos.',
    specs: ['Pila: 9 V · 0,3 Ω', 'Lámpara: 3 V · 0,3 A · 0,9 W'],
    tools: ['wire', 'battery', 'lamp'],
    successNote:
      'Encendida. Pero 9 V sobre una lámpara de 3 V no tienen final feliz: acaba fundiéndose. Ese es el problema del reto 2.',
    check(board, snap, _dt) {
      const max = lamps(board, snap).reduce((acc, l) => Math.max(acc, l.brightness), 0)
      return { ok: max > 0.5, progress: Math.min(1, max) }
    },
  },
  {
    id: 'no-la-quemes',
    title: 'No la quemes',
    tagline: 'La ley de Ohm',
    brief:
      'La pila entrega 9 V. La lámpara solo aguanta 3 V. Conéctala directa y verás qué pasa: baja la tensión sin apagarla.',
    objective: 'Brillo estable por encima del 55 %, sin fundir la lámpara.',
    hint: 'Una resistencia en serie se queda con el voltaje que sobra. A 0,3 A, cada ohmio se lleva 0,3 V.',
    specs: ['Pila: 9 V', 'Lámpara: 3 V · 0,3 A', 'Resistencia: 10–470 Ω · 0,25 W'],
    tools: ['wire', 'battery', 'lamp', 'resistor'],
    check(board, snap, dt, st) {
      const list = lamps(board, snap)
      if (list.length === 0 || list.some((l) => l.burned)) return hold(st, dt, 0.9, false)
      const max = Math.max(...list.map((l) => l.brightness))
      return hold(st, dt, 0.9, max > BRIGHT && max < 1.18)
    },
  },
  {
    id: 'dos-bocas',
    title: 'Dos bocas',
    tagline: 'Serie y corriente',
    brief:
      'Enciende dos lámparas con una sola pila sin que el consumo pase de 0,5 A. Comparten la corriente.',
    objective: 'Dos lámparas al 50 % o más, con la pila por debajo de 0,5 A.',
    hint: 'En serie, la misma corriente las atraviesa. Necesitan 3 V cada una; los otros 3 V sobran.',
    specs: ['Pila: 9 V', 'Lámparas: 2 × (3 V · 0,3 A)', 'Límite: 0,5 A'],
    tools: ['wire', 'battery', 'lamp', 'resistor'],
    check(board, snap, dt, st) {
      const list = lamps(board, snap)
      const ok =
        list.length >= 2 &&
        list.every((l) => !l.burned && l.brightness > 0.5) &&
        Math.abs(snap.batteryCurrent) <= 0.5
      return hold(st, dt, 0.9, ok)
    },
  },
  {
    id: 'control-remoto',
    title: 'Control remoto',
    tagline: 'Señal contra potencia',
    brief:
      'Pon un interruptor en el camino. Enciéndela y apágala con él, sin fundir la lámpara.',
    objective: 'Lámpara intacta: encendida al cerrar, apagada al abrir.',
    hint: 'Haz clic sobre el interruptor para abrirlo o cerrarlo. La lámpara sigue siendo de 3 V: recuerda el reto 2.',
    specs: ['Pila: 9 V', 'Lámpara: 3 V', 'Interruptor: abierto / cerrado'],
    tools: ['wire', 'battery', 'lamp', 'resistor', 'switch'],
    check(board, snap, _dt, st) {
      const list = lamps(board, snap)
      const on = anySwitchClosed(board, snap)
      const off = anySwitchOpen(board, snap)
      if (on) st.seenOn = true
      if (off) st.seenOff = true
      const intact = list.length > 0 && list.every((l) => !l.burned)
      const progress = (Number(st.seenOn) + Number(st.seenOff)) / 2
      return { ok: intact && st.seenOn && st.seenOff, progress }
    },
  },
  {
    id: 'dia-y-noche',
    title: 'Día y noche',
    tagline: 'Dos caminos',
    brief:
      'Un interruptor, dos niveles de luz: brillo pleno cerrado, luz tenue abierto. El interruptor no apaga: elige el camino.',
    objective: 'Cerrado: brillo > 75 %. Abierto: entre 12 % y 55 %.',
    hint: 'El interruptor no tiene que apagar la lámpara. Puede elegir entre dos caminos: uno conduce, el otro añade resistencia.',
    hintDiagram: [
      'pila(+) ──[ 20 Ω ]──A──┬──[ interruptor ]──┬──B──[ lámpara ]── pila(−)',
      ' '.repeat(23) + '│' + ' '.repeat(19) + '│',
      ' '.repeat(23) + '└──[ 20 Ω ]─────────┘',
    ].join('\n'),
    hintDetail:
      'Cerrado: la corriente se salta la segunda resistencia y la lámpara recibe ~3 V. Abierto: atraviesa las dos y se queda con ~0,7 V. Si las pones en serie, al abrir se apaga del todo, y eso no vale.',
    specs: ['Pila: 9 V', 'Lámpara: 3 V', 'Objetivo: 2 niveles estables'],
    tools: ['wire', 'battery', 'lamp', 'resistor', 'switch'],
    check(board, snap, _dt, st) {
      const list = lamps(board, snap)
      if (list.length === 0) return { ok: false, progress: 0 }
      const max = Math.max(...list.map((l) => l.brightness))
      const closed = switches(board).some((s) => s.closed)
      const open = switches(board).some((s) => !s.closed)
      if (closed && max > 0.75) st.seenBright = true
      if (open && max > DIM_MIN && max < DIM_MAX) st.seenDim = true
      const progress = (Number(st.seenBright) + Number(st.seenDim)) / 2
      return { ok: st.seenBright && st.seenDim, progress }
    },
  },
  {
    id: 'el-divisor',
    title: 'El divisor',
    tagline: 'La tensión se reparte',
    brief:
      'Dos resistencias en serie reparten los 9 V. Coloca la sonda en el punto medio hasta leer 3 V sin calentar nada.',
    objective: 'Sonda entre 2,7 V y 3,3 V, con la pila por debajo de 50 mA.',
    hint: 'Cada resistencia se queda una parte de la tensión proporcional a su valor. La que está del lado del positivo se lleva la mayor: para leer un tercio, debe ser el doble que la otra. Y usa valores altos: una señal no debe cargar la fuente.',
    hintDiagram: [
      'pila(+) ──[ R1 ]──●──[ R2 ]── pila(−)',
      ' '.repeat(18) + '│',
      ' '.repeat(16) + 'sonda',
    ].join('\n'),
    hintDetail:
      'Con 220 Ω del lado del positivo y 100 Ω del lado de la masa lees 2,81 V a 28 mA. Con 470 Ω y 220 Ω, 2,87 V a 13 mA. Con 20 Ω y 10 Ω leerías 3 V, pero a 300 mA: demasiada corriente para una señal.',
    specs: ['Pila: 9 V', 'Objetivo: 2,7–3,3 V', 'Consumo máximo: 50 mA'],
    tools: ['wire', 'battery', 'resistor', 'probe'],
    probe: { min: 2.7, max: 3.3 },
    maxCurrent: 0.05,
    successNote:
      'Ese punto medio ya es una señal: una tensión que otro circuito puede leer sin cargarla. Es la puerta de la era 1.',
    check(_board, snap, dt, st) {
      const voltage = snap.probeVoltage
      const inRange = voltage !== null && voltage >= 2.7 && voltage <= 3.3
      const lowCurrent = Math.abs(snap.batteryCurrent) <= 0.05
      return hold(st, dt, 0.8, inRange && lowCurrent)
    },
  },
]

/**
 * Primer reto de la era 1. Sirve como vertical slice: valida el transistor
 * como interruptor y la transición desde la Ruta de desarrollo.
 */
export const CHALLENGES_ERA1: Challenge[] = [
  {
    id: 'el-grifo',
    title: 'El grifo',
    tagline: 'La base abre el paso',
    brief:
      'La lámpara debe encenderse cuando el interruptor de la base está cerrado y apagarse cuando se abre. El transistor es el grifo que deja pasar la corriente.',
    objective: 'Con el interruptor cerrado la lámpara luce; con el interruptor abierto, se apaga.',
    hint: 'Pon la lámpara y una resistencia en serie entre el positivo y el colector. El emisor va a masa y la base al positivo a través del interruptor. La base no consume corriente: solo necesita superar 0,65 V.',
    hintDiagram: [
      'pila(+) ──[R]──[lámpara]── colector',
      '                              │',
      '                           transistor',
      '                              │',
      'pila(−) ────────────────── emisor',
      '',
      'pila(+) ──[interruptor]── base',
    ].join('\n'),
    specs: ['Pila: 9 V', 'Lámpara: 3 V', 'Transistor: Vbe ≥ 0,65 V', 'Base: alta impedancia'],
    tools: ['wire', 'battery', 'lamp', 'resistor', 'switch', 'transistor'],
    successNote:
      'El transistor ya funciona como interruptor. Con una tensión pequeña en la base, el colector deja pasar la corriente de la lámpara.',
    check(board, snap, _dt, st) {
      const lampValues = lamps(board, snap)
      const switchList = switches(board)
      const transistors = board.cells.flatMap((cell, index) =>
        cell?.kind === 'transistor' ? [Boolean(snap.readouts[index]?.on)] : [],
      )
      const bright = lampValues.some((lamp) => lamp.brightness > 0.5)
      const dark = lampValues.length > 0 && lampValues.every((lamp) => lamp.brightness < 0.12)
      if (switchList.some((sw) => sw.closed) && bright && transistors.some(Boolean)) {
        st.seenBright = true
      }
      if (
        switchList.some((sw) => !sw.closed) &&
        dark &&
        transistors.length > 0 &&
        transistors.every((on) => !on)
      ) {
        st.seenOff = true
      }
      return {
        ok: st.seenBright && st.seenOff,
        progress: (Number(st.seenBright) + Number(st.seenOff)) / 2,
      }
    },
  },
]

export const ALL_CHALLENGES: Challenge[] = [...CHALLENGES, ...CHALLENGES_ERA1]

export const ERA_CHALLENGES: Record<0 | 1, Challenge[]> = {
  0: CHALLENGES,
  1: CHALLENGES_ERA1,
}

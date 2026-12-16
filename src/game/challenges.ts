/**
 * Los ocho retos de la era 0. Cada reto es un predicado objetivo sobre el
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
      'Conecta una pila, una lámpara y cables en un circuito cerrado: lleva el positivo de la pila a un terminal de la lámpara y el otro terminal de vuelta al negativo. La lámpara debe encenderse.',
    objective: 'Que la lámpara se encienda.',
    hint: 'Cada componente tiene dos terminales. Une el positivo de la pila a un lado de la lámpara y el negativo al otro; los cables deben tocar los terminales, sin dejar huecos.',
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
      'La pila entrega 9 V y la lámpara admite 3 V. Añade una resistencia en serie para repartir la tensión y consigue que la lámpara se encienda de forma estable sin fundirse.',
    objective: 'Lámpara intacta y brillo estable por encima del 55 %.',
    hint: 'En serie significa en el mismo camino, una pieza después de otra. La resistencia se queda con la tensión que sobra. A 0,3 A, cada ohmio se lleva unos 0,3 V; prueba con una resistencia de 20 Ω y observa el brillo.',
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
      'Coloca dos lámparas una después de otra en el mismo camino y aliméntalas con una sola pila. Ambas deben encenderse sin que la pila entregue más de 0,5 A.',
    objective: 'Dos lámparas encendidas por encima del 50 % y consumo de la pila ≤ 0,5 A.',
    hint: 'Dos lámparas en serie comparten la misma corriente. Cada una necesita unos 3 V; los 3 V restantes pueden quedarse en una resistencia. Si las pones en paralelo, cada una pedirá su propia corriente y superarás el límite.',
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
      'Añade un interruptor al circuito para controlar la lámpara: al cerrarlo debe encenderse y al abrirlo debe apagarse, sin fundirla.',
    objective: 'Lámpara intacta; encendida con el interruptor cerrado y apagada con el abierto.',
    hint: 'Elige Seleccionar y toca el interruptor para abrirlo o cerrarlo. La lámpara sigue siendo de 3 V: mantén la resistencia del reto anterior en serie.',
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
    id: 'dos-ramas',
    title: 'Dos ramas',
    tagline: 'La corriente se reparte',
    brief:
      'Conecta dos lámparas en ramas separadas, una en paralelo con la otra. Ambas deben encenderse al mismo tiempo y la pila debe entregar más corriente que en un circuito en serie.',
    objective:
      'Dos lámparas encendidas por encima del 50 % y consumo de la pila entre 0,5 A y 1 A.',
    hint: 'En paralelo, cada rama recibe la misma tensión de la pila, pero cada una pide su propia corriente: las corrientes se suman. Pon una resistencia en serie con cada lámpara para no fundirla.',
    specs: ['Pila: 9 V', 'Lámparas: 2 × (3 V · 0,3 A)', 'Consumo: 0,5–1 A'],
    tools: ['wire', 'battery', 'lamp', 'resistor'],
    check(board, snap, dt, st) {
      const list = lamps(board, snap)
      const current = Math.abs(snap.batteryCurrent)
      const ok =
        list.length >= 2 &&
        list.every((l) => !l.burned && l.brightness > 0.5) &&
        current >= 0.5 &&
        current <= 1
      return hold(st, dt, 0.9, ok)
    },
  },
  {
    id: 'ramas-independientes',
    title: 'Ramas independientes',
    tagline: 'Una rama, un interruptor',
    brief:
      'Monta dos lámparas en ramas paralelas y coloca un interruptor solo en una de ellas. Al abrir el interruptor, una lámpara debe apagarse y la otra seguir encendida.',
    objective:
      'Interruptor cerrado: dos lámparas encendidas. Interruptor abierto: una encendida y una apagada.',
    hint: 'Cada rama en paralelo es un camino independiente. El interruptor solo corta la rama donde está colocado; la otra sigue recibiendo tensión de la pila.',
    specs: ['Pila: 9 V', 'Lámparas: 2 × (3 V · 0,3 A)', 'Interruptor: una sola rama'],
    tools: ['wire', 'battery', 'lamp', 'resistor', 'switch'],
    check(board, snap, _dt, st) {
      const list = lamps(board, snap)
      const switchList = switches(board)
      const bright = list.filter((l) => !l.burned && l.brightness > 0.5).length
      if (switchList.some((sw) => sw.closed) && bright >= 2) st.seenBright = true
      if (
        switchList.some((sw) => !sw.closed) &&
        list.length >= 2 &&
        bright === 1 &&
        list.some((lamp) => !lamp.burned && lamp.brightness < 0.12)
      ) {
        st.seenOff = true
      }
      return {
        ok: st.seenBright && st.seenOff,
        progress: (Number(st.seenBright) + Number(st.seenOff)) / 2,
      }
    },
  },
  {
    id: 'dia-y-noche',
    title: 'Día y noche',
    tagline: 'Dos caminos',
    brief:
      'Aplica lo aprendido con ramas en paralelo: haz que un solo interruptor elija entre dos niveles de luz. Cerrado, la lámpara debe encenderse al máximo; abierto, debe quedar tenue pero encendida.',
    objective: 'Cerrado: brillo > 75 %. Abierto: brillo entre 12 % y 55 %.',
    hint: 'Usa dos caminos en paralelo: uno pasa por una resistencia y el otro se salta parte del recorrido. El interruptor decide cuál se usa. Si lo colocas solo en serie, al abrirlo la lámpara se apaga del todo y no sirve.',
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
      'Construye un divisor de tensión con dos resistencias en serie. Coloca la sonda en el punto medio y consigue una lectura de 2,7 V a 3,3 V sin que la pila entregue más de 50 mA.',
    objective: 'Sonda entre 2,7 V y 3,3 V; consumo de la pila ≤ 50 mA.',
    hint: 'Cada resistencia se queda una parte de la tensión. Para leer un tercio, la resistencia del lado positivo debe ser aproximadamente el doble que la otra. Si usas resistencias bajas, la corriente es muy elevada; si usas resistencias altas, la corriente es baja y la señal no carga la pila.',
    hintDiagram: [
      'pila(+) ──[ R1 ]──●──[ R2 ]── pila(−)',
      ' '.repeat(18) + '│',
      ' '.repeat(16) + 'sonda',
    ].join('\n'),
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
      'Usa el transistor como interruptor: el interruptor controla la base y la lámpara se alimenta a través del colector y el emisor. Cerrado el interruptor, la lámpara debe encenderse; abierto, apagarse.',
    objective:
      'Interruptor cerrado: lámpara encendida. Interruptor abierto: lámpara apagada. El transistor debe conducir y cortar.',
    hint: 'Coloca la lámpara y una resistencia en serie entre el positivo de la pila y el colector. Conecta el emisor al negativo. Lleva el positivo a la base a través del interruptor. La base no consume corriente: basta con superar 0,65 V. Rota el transistor con R si la base no queda en el lado correcto.',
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

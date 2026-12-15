import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { Engine } from './sim/engine'
import {
  ALL_CHALLENGES,
  ERA_CHALLENGES,
  freshRuntime,
  type ChallengeRuntime,
  type ChallengeTool,
} from './game/challenges'
import {
  beginAttempt,
  componentPlaced,
  endAttempt,
  firstLampAlreadySeen,
  firstLampLit,
  getStudy,
  hintOpened,
  initStudy,
  pageHidden,
  prestigeDone,
  productionStarted,
  resetStudy,
  studyContext,
  submitSurvey,
  upgradeBought,
  workshopEntered,
  workshopLeft,
} from './game/telemetry'
import {
  availableDevelopmentPoints,
  clearProgress,
  emptyProgress,
  loadProgress,
  recordCompletion,
  saveProgress,
  switchEra,
  touchIndex,
  unlockDevelopmentNode,
  type EraId,
  type Progress,
} from './game/progress'
import {
  accrue,
  buyUpgrade,
  challengeReward,
  claimReward,
  createWorkshop,
  nextUpgradeCost,
  patentAvailable,
  patentProgress,
  patentsEarned,
  prestige,
  productionRateFor,
  sanitizeBoard,
  upgradeDef,
  upgradeLevel,
  type UpgradeId,
  type WorkshopMode,
  type WorkshopState,
} from './game/workshop'
import { clearWorkshop, loadWorkshop, saveWorkshop } from './game/workshopStorage'
import {
  clearAllChallengeBoards,
  clearChallengeBoard,
  loadChallengeBoard,
  saveChallengeBoard,
} from './game/challengeStorage'
import { summarize, type StudyRecord } from './game/study'
import type { Board, Cell, Rot } from './sim/types'
import type { DeviceClass } from './game/device'
import BoardCanvas, { CELL } from './ui/BoardCanvas'
import Palette, { type Tool } from './ui/Palette'
import Inspector from './ui/Inspector'
import ChallengePanel from './ui/ChallengePanel'
import WorkshopPanel from './ui/WorkshopPanel'
import PrestigeModal from './ui/PrestigeModal'
import SuccessModal from './ui/SuccessModal'
import IntroSplash from './ui/IntroSplash'
import BatteryLimitModal from './ui/BatteryLimitModal'
import MobileDock, { type MobileTab } from './ui/MobileDock'
import TourOverlay, { type TourStep } from './ui/TourOverlay'
import { markTourSeen, resetTour, tourHasBeenSeen } from './game/tour'
import { introHasBeenSeen, markIntroSeen, resetIntro } from './game/intro'
import DataPanel from './ui/DataPanel'
import DevelopmentPanel from './ui/DevelopmentPanel'

const DT = 1 / 120
/** Deja ver el resultado del reto antes de cubrirlo con el modal. */
const SUCCESS_MODAL_DELAY = 800
const TITLES = Object.fromEntries(
  ALL_CHALLENGES.map((challenge) => [challenge.id, challenge.title]),
)

const DEV_ERA1 = import.meta.env.DEV && new URLSearchParams(window.location.search).has('era1')

const WORKSHOP_BASE: ChallengeTool[] = ['wire', 'battery', 'lamp', 'resistor']

/** El taller empieza con el kit del reto 1 y crece con las lecciones. */
function workshopTools(unlocked: number, era1 = false): ChallengeTool[] {
  const tools = [...WORKSHOP_BASE]
  if (unlocked >= 3) tools.push('switch')
  if (unlocked >= 5) tools.push('probe')
  if (era1) tools.push('transistor')
  return tools
}

const ZOOM_STEPS = [1, 1.5, 2, 3] as const

interface Boot {
  era: EraId
  index: number
  unlocked: number
  progress: Progress | null
  workshop: WorkshopState
  mode: WorkshopMode
  challengeBoard: Board | null
  challengeCompleted: boolean
}

/**
 * Punto de entrada: retoma el progreso, el taller y el tablero guardado del
 * reto actual. `?reto=N` y `?taller=1` siguen disponibles en desarrollo.
 */
function loadBoot(): Boot {
  const progress = loadProgress()
  let era: EraId =
    progress?.era === 1 && progress.development.unlockedNodes.includes('transistor') ? 1 : 0
  let list = ERA_CHALLENGES[era]
  let unlocked = Math.max(0, Math.min(list.length - 1, progress?.unlocked ?? 0))
  let index = Math.max(0, Math.min(list.length - 1, progress?.lastIndex ?? 0))
  let workshop = loadWorkshop() ?? createWorkshop()
  let mode: WorkshopMode = workshop.mode

  if (import.meta.env.DEV) {
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('reto')
    if (raw) {
      const value = Number(raw)
      if (Number.isFinite(value)) {
        era = 0
        list = ERA_CHALLENGES[era]
        index = Math.max(0, Math.min(list.length - 1, Math.floor(value) - 1))
        unlocked = Math.max(unlocked, index)
        mode = 'challenges'
      }
    }
    const seed = Number(params.get('chispas') ?? '0')
    if (params.get('taller') === '1' || seed > 0) {
      unlocked = Math.max(unlocked, 1)
      mode = 'workshop'
    }
    if (Number.isFinite(seed) && seed > 0) {
      workshop = {
        ...workshop,
        chispas: seed,
        runEarned: Math.max(workshop.runEarned, seed),
      }
    }
  }

  if (unlocked < 1) mode = 'challenges'
  index = Math.min(index, unlocked)
  const challengeBoard = mode === 'challenges' ? loadChallengeBoard(list[index].id) : null
  const challengeCompleted = Boolean(challengeBoard && progress?.best[list[index].id])

  return {
    era,
    index,
    unlocked,
    progress,
    workshop,
    mode,
    challengeBoard,
    challengeCompleted,
  }
}

const HOTKEYS: Record<string, Tool> = {
  '1': 'select',
  '2': 'wire',
  '3': 'battery',
  '4': 'lamp',
  '5': 'resistor',
  '6': 'switch',
  '7': 'probe',
  '8': 'transistor',
  '0': 'erase',
}

export default function App({ device }: { device: DeviceClass }) {
  const [boot] = useState(loadBoot)
  const [initialStudy] = useState<StudyRecord>(() => initStudy())
  const [introOpen, setIntroOpen] = useState(() => !introHasBeenSeen())
  const [introFirstTime, setIntroFirstTime] = useState(introOpen)
  const [engine] = useState(() => {
    const e = new Engine()
    if (boot.mode === 'workshop') e.setBoard(sanitizeBoard(boot.workshop.board))
    else if (boot.challengeBoard) e.setBoard(boot.challengeBoard)
    else e.load(ERA_CHALLENGES[boot.era][boot.index].start ?? [])
    return e
  })

  const [era, setEra] = useState<EraId>(boot.era)
  const [challengeIndex, setChallengeIndex] = useState(boot.index)
  const [unlocked, setUnlocked] = useState(boot.unlocked)
  const [mode, setMode] = useState<WorkshopMode>(boot.mode)
  const [workshop, setWorkshop] = useState<WorkshopState>(boot.workshop)
  const [success, setSuccess] = useState(boot.challengeCompleted)
  const [successOpen, setSuccessOpen] = useState(false)
  const [batteryLimitOpen, setBatteryLimitOpen] = useState(false)
  const [runStats, setRunStats] = useState<{ seconds: number; burns: number } | null>(() => {
    const best = boot.progress?.best[ERA_CHALLENGES[boot.era][boot.index].id]
    return boot.challengeCompleted && best
      ? { seconds: best.seconds, burns: best.burns }
      : null
  })
  const [lastReward, setLastReward] = useState<number | null>(null)
  const [tool, setTool] = useState<Tool>(boot.mode === 'workshop' ? 'select' : boot.index === 0 ? 'battery' : 'select')
  const [rot, setRot] = useState<Rot>(0)
  const [resistorValue, setResistorValue] = useState(100)
  const [selected, setSelected] = useState<{ x: number; y: number } | null>(null)
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [dataOpen, setDataOpen] = useState(false)
  const [prestigeOpen, setPrestigeOpen] = useState(false)
  const isPhone = device === 'phone'
  const [coarse] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)').matches),
  )
  const [zoom, setZoom] = useState(device === 'phone' ? 2 : 1)
  const [boardSide, setBoardSide] = useState(() => {
    if (typeof window === 'undefined') return 750
    const native = engine.board.w * CELL
    const compact = window.matchMedia?.('(max-width: 960px)').matches ?? false
    const cap = compact ? native : Math.min(native, window.innerHeight - 150)
    return Math.max(200, Math.min(window.innerWidth - 36, cap))
  })
  const [rotateHint, setRotateHint] = useState(true)
  const [mobileTab, setMobileTab] = useState<MobileTab>(
    boot.mode === 'workshop' ? 'workshop' : 'challenge',
  )
  const [dockExpanded, setDockExpanded] = useState(false)
  const [tourOpen, setTourOpen] = useState(false)
  const [tourStep, setTourStep] = useState(0)
  const [treeOpen, setTreeOpen] = useState(false)
  const tourDismissedRef = useRef(false)
  const tourStartTabRef = useRef<MobileTab>('challenge')
  const [, force] = useReducer((n: number) => n + 1, 0)

  const progressStoreRef = useRef<Progress>(boot.progress ?? emptyProgress())
  const challengesRef = useRef(ERA_CHALLENGES[boot.era])
  challengesRef.current = ERA_CHALLENGES[era]
  const eraRef = useRef<EraId>(boot.era)
  eraRef.current = era
  const initialAttemptRef = useRef(false)
  const firstLampSeenRef = useRef(firstLampAlreadySeen())
  const modeRef = useRef<WorkshopMode>(boot.mode)
  const workshopRef = useRef<WorkshopState>(boot.workshop)
  const productionSeenRef = useRef(false)
  const saveDirtyRef = useRef(false)
  const lastSaveRef = useRef(0)
  const challengeDirtyRef = useRef(false)
  const lastChallengeSaveRef = useRef(0)
  const restoredCompletedRef = useRef(boot.challengeCompleted)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const workshopLevel = Math.max(unlocked, progressStoreRef.current.eras['0'].unlocked)
  const workshopUnlocked = era === 1 || workshopLevel >= 1
  const activeTools: ChallengeTool[] =
    mode === 'workshop'
      ? workshopTools(workshopLevel, era === 1 || DEV_ERA1)
      : challengesRef.current[challengeIndex].tools

  const noticeTimer = useRef<number | null>(null)
  const flash = useCallback((text: string) => {
    setNotice(text)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2400)
  }, [])

  useEffect(
    () => () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    },
    [],
  )

  const openIntro = useCallback(() => {
    setIntroFirstTime(false)
    setIntroOpen(true)
  }, [])

  const closeIntro = useCallback(() => {
    markIntroSeen()
    setIntroOpen(false)
  }, [])

  /** Guarda el taller completo, con el tablero que hay ahora mismo en el motor. */  const commitWorkshop = useCallback(
    (next: WorkshopState) => {
      workshopRef.current = next
      setWorkshop(next)
      saveWorkshop(next)
      saveDirtyRef.current = false
      lastSaveRef.current = performance.now()
    },
    [],
  )

  const persistWorkshop = useCallback(() => {
    const next = {
      ...workshopRef.current,
      board: sanitizeBoard(engine.board),
    }
    workshopRef.current = next
    saveWorkshop(next)
    saveDirtyRef.current = false
    lastSaveRef.current = performance.now()
  }, [engine])

  const chooseTool = useCallback((next: Tool) => {
    setTool(next)
  }, [])

  const changeZoom = useCallback(
    (direction: 1 | -1) => {
      const currentIndex = ZOOM_STEPS.indexOf(zoom as (typeof ZOOM_STEPS)[number])
      const nextIndex = Math.max(0, Math.min(ZOOM_STEPS.length - 1, currentIndex + direction))
      const next = ZOOM_STEPS[nextIndex]
      if (next === zoom) return
      const box = scrollRef.current
      const centerX =
        box && box.scrollWidth > 0
          ? (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth
          : 0.5
      const centerY =
        box && box.scrollHeight > 0
          ? (box.scrollTop + box.clientHeight / 2) / box.scrollHeight
          : 0.5
      setZoom(next)
      requestAnimationFrame(() => {
        const frame = scrollRef.current
        if (!frame) return
        frame.scrollLeft = centerX * frame.scrollWidth - frame.clientWidth / 2
        frame.scrollTop = centerY * frame.scrollHeight - frame.clientHeight / 2
      })
    },
    [zoom],
  )

  const runtimeRef = useRef<ChallengeRuntime>(freshRuntime())
  const attemptRef = useRef({ id: '', start: performance.now(), burns: 0 })
  const progressRef = useRef(0)
  const okRef = useRef(false)
  const wonRef = useRef(boot.challengeCompleted)
  const indexRef = useRef(0)
  const challengeRef = useRef(challengesRef.current[0])
  challengeRef.current = challengesRef.current[challengeIndex]
  indexRef.current = challengeIndex

  const cellOf = (x: number, y: number): Cell | null => engine.board.cells[y * engine.board.w + x]

  const startAttemptFor = useCallback(
    (challengeId: string, index: number) => {
      attemptRef.current = {
        id: beginAttempt(challengeId, index),
        start: performance.now(),
        burns: engine.burnCount,
      }
    },
    [engine],
  )

  const finishAttemptNow = useCallback(
    (outcome: 'completed' | 'switched' | 'restarted' | 'left') => {
      const attempt = attemptRef.current
      if (!attempt.id) return
      endAttempt(
        attempt.id,
        outcome,
        (performance.now() - attempt.start) / 1000,
        engine.burnCount - attempt.burns,
      )
      attemptRef.current = { id: '', start: performance.now(), burns: engine.burnCount }
    },
    [engine],
  )

  // Un intento empieza con la primera modificación real, no al restaurar.
  const ensureAttemptForCurrent = useCallback(() => {
    if (modeRef.current !== 'challenges') return
    if (attemptRef.current.id) return
    startAttemptFor(challengesRef.current[indexRef.current].id, indexRef.current)
  }, [startAttemptFor])

  const saveCurrentChallengeBoard = useCallback(() => {
    saveChallengeBoard(challengesRef.current[indexRef.current].id, engine.board)
    challengeDirtyRef.current = false
    lastChallengeSaveRef.current = performance.now()
  }, [engine])

  // El primer intento se abre una sola vez, aunque StrictMode monte dos veces.
  // Si el tablero viene restaurado, no se abre intento hasta la primera edición.
  useEffect(() => {
    if (introOpen) return
    if (initialAttemptRef.current) return
    if (boot.mode !== 'challenges') return
    initialAttemptRef.current = true
    if (boot.challengeBoard) return
    startAttemptFor(challengesRef.current[boot.index].id, boot.index)
  }, [boot.challengeBoard, boot.index, boot.mode, introOpen, startAttemptFor])

  // Si la presentación se cierra tras un reinicio, el intento empieza entonces,
  // no mientras el jugador está leyendo la introducción.
  useEffect(() => {
    if (introOpen) return
    if (!initialAttemptRef.current) return
    if (modeRef.current !== 'challenges') return
    if (attemptRef.current.id) return
    ensureAttemptForCurrent()
  }, [introOpen, ensureAttemptForCurrent])

  // Consolida el modo de arranque (incluidos los atajos de QA) en el taller.
  useEffect(() => {
    const next = { ...workshopRef.current, mode: modeRef.current }
    workshopRef.current = next
    saveWorkshop(next)
  }, [])

  // Al cambiar de modo o de reto centra el tablero dentro de la ventana de zoom.
  useEffect(() => {
    const frame = scrollRef.current
    if (!frame) return
    const center = () => {
      frame.scrollLeft = Math.max(0, (frame.scrollWidth - frame.clientWidth) / 2)
      frame.scrollTop = Math.max(0, (frame.scrollHeight - frame.clientHeight) / 2)
    }
    center()
    const raf = requestAnimationFrame(center)
    return () => cancelAnimationFrame(raf)
  }, [challengeIndex, mode, boardSide])

  // El tablero es cuadrado: en escritorio lo limita la altura disponible;
  // en móvil/tablet manda el ancho de la columna y la página puede desplazarse.
  useEffect(() => {
    const frame = scrollRef.current
    if (!frame) return
    const measure = () => {
      const native = engine.board.w * CELL
      const compact = window.matchMedia?.('(max-width: 960px)').matches ?? false
      const cap = compact ? native : Math.min(native, window.innerHeight - 150)
      setBoardSide(Math.max(180, Math.min(frame.clientWidth, cap)))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [engine, engine.board.w, mode])

  // Al completar un reto se abre el modal de victoria después de dejar ver
  // brevemente el resultado de la validación.
  useEffect(() => {
    if (!success || mode !== 'challenges' || restoredCompletedRef.current) return
    const timer = window.setTimeout(() => {
      setSuccessOpen(true)
    }, SUCCESS_MODAL_DELAY)
    return () => window.clearTimeout(timer)
  }, [success, mode])

  // En móvil, el dock sigue al modo activo cuando este cambia.
  useEffect(() => {
    if (!isPhone) return
    setMobileTab(mode === 'workshop' ? 'workshop' : 'challenge')
  }, [mode, isPhone])

  const goTo = useCallback(
    (
      next: number,
      options: { restart?: boolean; saveCurrent?: boolean; startAttempt?: boolean } = {},
    ) => {
      const clamped = Math.max(0, Math.min(challengesRef.current.length - 1, next))
      const restart = options.restart === true
      if (!restart && options.saveCurrent !== false && modeRef.current === 'challenges') {
        saveChallengeBoard(challengesRef.current[indexRef.current].id, engine.board)
      }
      finishAttemptNow(clamped === indexRef.current ? 'restarted' : 'switched')

      const target = challengesRef.current[clamped]
      const saved = restart ? null : loadChallengeBoard(target.id)
      if (restart) clearChallengeBoard(target.id)
      const best = progressStoreRef.current.best[target.id]
      const restoredCompleted = Boolean(saved && best)

      indexRef.current = clamped
      setChallengeIndex(clamped)
      setSelected(null)
      setTool(clamped === 0 ? 'battery' : 'select')
      setRot(0)
      setHover(null)
      setNotice(null)
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
      runtimeRef.current = freshRuntime()
      attemptRef.current = { id: '', start: performance.now(), burns: engine.burnCount }
      progressRef.current = 0
      okRef.current = false
      wonRef.current = restoredCompleted
      restoredCompletedRef.current = restoredCompleted
      challengeDirtyRef.current = false
      lastChallengeSaveRef.current = performance.now()
      setSuccess(restoredCompleted)
      setSuccessOpen(false)
      setRunStats(
        restoredCompleted && best
          ? { seconds: best.seconds, burns: best.burns }
          : null,
      )
      setLastReward(null)
      if (saved) engine.setBoard(saved)
      else engine.load(target.start ?? [])
      progressStoreRef.current = touchIndex(progressStoreRef.current, clamped)
      saveProgress(progressStoreRef.current)
      if (saved) {
        flash('Tablero restaurado. Pulsa Reiniciar para empezar de cero.')
      } else if (options.startAttempt !== false) {
        startAttemptFor(target.id, clamped)
      }
      force()
    },
    [engine, finishAttemptNow, flash, isPhone, startAttemptFor],
  )

  const unlockTransistor = useCallback(() => {
    const current = progressStoreRef.current
    if (current.development.unlockedNodes.includes('transistor')) return
    if (availableDevelopmentPoints(current, workshopRef.current.patents) < 1) return
    const next = unlockDevelopmentNode(current, 'transistor')
    progressStoreRef.current = next
    saveProgress(next)
    flash('Nodo Transistor desbloqueado. La Era 1 ya está disponible.')
    force()
  }, [flash])

  const enterEra = useCallback(
    (target: EraId) => {
      if (target === eraRef.current) return
      if (target === 1 && !progressStoreRef.current.development.unlockedNodes.includes('transistor')) {
        return
      }

      if (modeRef.current === 'challenges') {
        saveChallengeBoard(challengesRef.current[indexRef.current].id, engine.board)
      } else {
        const nextWorkshop: WorkshopState = {
          ...workshopRef.current,
          board: sanitizeBoard(engine.board),
          mode: 'challenges',
        }
        workshopRef.current = nextWorkshop
        saveWorkshop(nextWorkshop)
      }
      finishAttemptNow('switched')

      const nextWorkshop: WorkshopState = { ...workshopRef.current, mode: 'challenges' }
      workshopRef.current = nextWorkshop
      saveWorkshop(nextWorkshop)
      modeRef.current = 'challenges'
      setMode('challenges')

      const nextProgress = switchEra(progressStoreRef.current, target)
      progressStoreRef.current = nextProgress
      saveProgress(nextProgress)

      const list = ERA_CHALLENGES[target]
      challengesRef.current = list
      const idx = Math.max(0, Math.min(list.length - 1, nextProgress.lastIndex))
      const targetChallenge = list[idx]
      const saved = loadChallengeBoard(targetChallenge.id)
      const best = nextProgress.best[targetChallenge.id]
      const restoredCompleted = Boolean(saved && best)

      eraRef.current = target
      setEra(target)
      indexRef.current = idx
      setChallengeIndex(idx)
      setUnlocked(nextProgress.unlocked)
      setSelected(null)
      setTool(idx === 0 ? 'battery' : 'select')
      setRot(0)
      setHover(null)
      setNotice(null)
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
      runtimeRef.current = freshRuntime()
      attemptRef.current = { id: '', start: performance.now(), burns: engine.burnCount }
      progressRef.current = 0
      okRef.current = false
      wonRef.current = restoredCompleted
      restoredCompletedRef.current = restoredCompleted
      challengeDirtyRef.current = false
      lastChallengeSaveRef.current = performance.now()
      setSuccess(restoredCompleted)
      setSuccessOpen(false)
      setRunStats(
        restoredCompleted && best
          ? { seconds: best.seconds, burns: best.burns }
          : null,
      )
      setLastReward(null)
      setTreeOpen(false)
      setMobileTab('challenge')
      if (saved) engine.setBoard(saved)
      else engine.load(targetChallenge.start ?? [])
      if (saved) {
        flash('Tablero de Era 1 restaurado. Pulsa Reiniciar para empezar de cero.')
      } else {
        startAttemptFor(targetChallenge.id, idx)
      }
      force()
    },
    [engine, finishAttemptNow, flash, startAttemptFor],
  )

  const enterWorkshop = useCallback(() => {
    if (modeRef.current === 'workshop' || !workshopUnlocked) return
    if (modeRef.current === 'challenges') {
      saveChallengeBoard(challengesRef.current[indexRef.current].id, engine.board)
      challengeDirtyRef.current = false
    }
    finishAttemptNow('left')
    const next: WorkshopState = { ...workshopRef.current, mode: 'workshop' }
    workshopRef.current = next
    saveWorkshop(next)
    modeRef.current = 'workshop'
    setMode('workshop')
    engine.setBoard(sanitizeBoard(next.board))
    setSelected(null)
    setHover(null)
    setRot(0)
    setTool('select')
    setNotice(null)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    saveDirtyRef.current = false
    lastSaveRef.current = performance.now()
    workshopEntered()
    force()
  }, [engine, finishAttemptNow, workshopUnlocked])

  const openChallenges = useCallback(() => {
    if (modeRef.current === 'challenges') return
    const next: WorkshopState = {
      ...workshopRef.current,
      board: sanitizeBoard(engine.board),
      mode: 'challenges',
    }
    workshopRef.current = next
    saveWorkshop(next)
    modeRef.current = 'challenges'
    setMode('challenges')
    setSelected(null)
    setHover(null)
    workshopLeft()
    goTo(challengeIndex, { saveCurrent: false })
  }, [challengeIndex, engine, goTo])

  const openMobileTab = useCallback(
    (tab: MobileTab) => {
      if (tab === 'tree') {
        setTreeOpen(true)
        return
      }
      if (tab === 'challenge') {
        openChallenges()
        setMobileTab('challenge')
        return
      }
      if (tab === 'workshop') {
        if (!workshopUnlocked) return
        enterWorkshop()
        setMobileTab('workshop')
        return
      }
      setMobileTab(tab)
    },
    [enterWorkshop, openChallenges, workshopUnlocked],
  )

  const tourSteps = useMemo<TourStep[]>(() => {
    const modeStep: TourStep = {
      id: 'mode-panel',
      target: '[data-tour="mode-panel"]',
      title: 'Retos y taller',
      body: 'El panel de la derecha muestra el reto activo o el taller: objetivo, progreso, pistas y producción. La barra superior cambia de modo y abre Datos, la guía, Reparar y Reiniciar.',
    }
    const piecesStep: TourStep = {
      id: 'pieces',
      target: '[data-tour="palette"]',
      title: 'Componentes',
      body: 'Aquí eliges pila, cable, lámpara, resistencia, interruptor o sonda. Resistencia expande sus valores para la próxima pieza; la herramienta activa se usa en el tablero.',
    }
    const workspaceStep: TourStep = {
      id: 'workspace',
      target: '[data-tour="workspace"]',
      title: 'Espacio de trabajo',
      body: 'Coloca y rota piezas, tiende cables y mide tensiones. El zoom y la sonda viven aquí; el estado inferior resume nodos, corriente y brillo.',
    }
    const inspectorStep: TourStep = {
      id: 'inspector',
      target: '[data-tour="workspace"]',
      title: 'Inspector',
      body: 'El Inspector vive en un overlay del tablero. Selecciona un componente para ver solo sus lecturas; es de solo lectura. Las acciones se hacen desde el tablero o el teclado.',
    }
    const treeStep: TourStep = {
      id: 'tree',
      target: isPhone ? '[data-tour="tab-tree"]' : '[data-tour="tree-open"]',
      title: 'Ruta de desarrollo',
      body: 'La ruta conecta los hitos de las eras. La primera patente abre el nodo Transistor y el siguiente salto de abstracción.',
    }

    if (isPhone) {
      return [
        {
          ...modeStep,
          body: 'El dock inferior muestra el reto o el taller: objetivo, progreso, pistas y producción. Toca su cabecera para expandirlo; la barra inferior cambia de sección.',
          tab: mode === 'workshop' ? 'workshop' : 'challenge',
        },
        {
          ...piecesStep,
          body: 'La pestaña Piezas guarda las herramientas. Resistencia expande sus valores para la próxima pieza; la herramienta activa se usa en el tablero.',
          tab: 'pieces',
        },
        {
          ...workspaceStep,
          body: 'El tablero ocupa la parte superior. Usa los botones de zoom del overlay y toca una celda para colocar. El estado de la cabecera resume el circuito.',
        },
        inspectorStep,
        treeStep,
        {
          id: 'more',
          target: '[data-tour="mobile-more"]',
          title: 'Más',
          body: 'Desde Más abres los datos del playtest, la guía, Reparar y Reiniciar. La barra inferior te devuelve al reto, al taller, a Piezas, a la Ruta o al Inspector en cualquier momento.',
          tab: 'more',
        },
      ]
    }

    return [modeStep, piecesStep, workspaceStep, inspectorStep, treeStep]
  }, [isPhone, mode])

  const startTour = useCallback(() => {
    tourDismissedRef.current = false
    tourStartTabRef.current = mobileTab
    setTourStep(0)
    setTourOpen(true)
  }, [mobileTab])

  const finishTour = useCallback(() => {
    tourDismissedRef.current = true
    markTourSeen()
    setTourOpen(false)
    setTourStep(0)
    if (isPhone) setMobileTab(tourStartTabRef.current)
  }, [isPhone])

  const handleIntroTour = useCallback(() => {
    closeIntro()
    startTour()
  }, [closeIntro, startTour])

  useEffect(() => {
    if (introOpen || tourOpen || tourDismissedRef.current) return
    if (tourHasBeenSeen()) return
    startTour()
  }, [introOpen, tourOpen, startTour])

  useEffect(() => {
    if (!tourOpen || !isPhone) return
    const step = tourSteps[tourStep]
    if (step?.tab && mobileTab !== step.tab) setMobileTab(step.tab)
  }, [tourOpen, tourStep, isPhone, mobileTab, tourSteps])

  useEffect(() => {
    if (!tourOpen) return
    if (introOpen || success) {
      finishTour()
    }
  }, [tourOpen, introOpen, success, finishTour])

  const buy = useCallback(
    (id: UpgradeId) => {
      const current: WorkshopState = {
        ...workshopRef.current,
        board: sanitizeBoard(engine.board),
      }
      const cost = nextUpgradeCost(current, id)
      const next = buyUpgrade(current, id)
      if (next === current || cost == null) return
      const rateAfter = productionRateFor(engine.board, engine.snapshot, next)
      commitWorkshop(next)
      upgradeBought(id, upgradeLevel(next, id), cost, rateAfter)
      flash(`Mejora comprada: ${upgradeDef(id).name} nivel ${upgradeLevel(next, id)}.`)
      force()
    },
    [commitWorkshop, engine, flash],
  )

  const doPrestige = useCallback(() => {
    const current: WorkshopState = {
      ...workshopRef.current,
      board: sanitizeBoard(engine.board),
    }
    if (!patentAvailable(current)) return
    const rateBefore = productionRateFor(engine.board, engine.snapshot, current)
    const earned = patentsEarned(current)
    const runEarned = current.runEarned
    const next = prestige(current)
    commitWorkshop(next)
    productionSeenRef.current = false
    prestigeDone(next.patents, runEarned, rateBefore)
    setPrestigeOpen(true)
    flash(
      `${earned} patente${earned > 1 ? 's' : ''} registrada${earned > 1 ? 's' : ''}. La run vuelve a cero.`,
    )
    force()
  }, [commitWorkshop, engine, flash])

  // Bucle de simulación: paso fijo, independiente del refresco de pantalla.
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let acc = 0
    let ui = 0
    let won = false

    const frame = (now: number) => {
      const real = Math.min(0.12, (now - last) / 1000)
      last = now
      acc = Math.min(acc + real, 0.3)

      let steps = 0
      while (acc >= DT && steps < 24) {
        engine.step(DT)
        if (modeRef.current === 'challenges') {
          const challenge = challengeRef.current
          const result = challenge.check(engine.board, engine.snapshot, DT, runtimeRef.current)
          progressRef.current = result.progress
          if (result.ok) okRef.current = true
        }
        acc -= DT
        steps++
      }

      if (modeRef.current === 'workshop') {
        const rate = productionRateFor(engine.board, engine.snapshot, workshopRef.current)
        if (rate > 0.0001) {
          workshopRef.current = accrue(workshopRef.current, rate, real)
          saveDirtyRef.current = true
          if (!productionSeenRef.current) {
            productionSeenRef.current = true
            productionStarted(rate)
          }
        }
        if (saveDirtyRef.current && now - lastSaveRef.current > 1500) {
          persistWorkshop()
        }
      }

      if (
        modeRef.current === 'challenges' &&
        challengeDirtyRef.current &&
        now - lastChallengeSaveRef.current > 750
      ) {
        saveCurrentChallengeBoard()
      }

      if (
        modeRef.current === 'challenges' &&
        !firstLampSeenRef.current &&
        engine.snapshot.brightness.some((value) => value > 0.05)
      ) {
        firstLampSeenRef.current = true
        firstLampLit(challengeRef.current.id)
      }

      if (modeRef.current === 'challenges' && okRef.current && !won && !wonRef.current) {
        won = true
        wonRef.current = true
        const seconds = (performance.now() - attemptRef.current.start) / 1000
        const burns = engine.burnCount - attemptRef.current.burns
        if (!attemptRef.current.id) ensureAttemptForCurrent()
        finishAttemptNow('completed')
        const current = challengesRef.current[indexRef.current]
        const updated = recordCompletion(
          progressStoreRef.current,
          current.id,
          indexRef.current,
          seconds,
          burns,
          challengesRef.current.length,
        )
        progressStoreRef.current = updated
        saveProgress(updated)
        setUnlocked(updated.unlocked)
        setRunStats({ seconds, burns })
        setSuccess(true)
        saveCurrentChallengeBoard()
        const reward = challengeReward(current.id)
        const claimed = claimReward(workshopRef.current, current.id, reward)
        if (claimed !== workshopRef.current) {
          commitWorkshop(claimed)
          setLastReward(reward)
        } else {
          setLastReward(null)
        }
      }

      ui += real
      if (ui > 0.07) {
        ui = 0
        if (modeRef.current === 'workshop') setWorkshop(workshopRef.current)
        force()
      }
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [
    engine,
    challengeIndex,
    finishAttemptNow,
    flash,
    commitWorkshop,
    persistWorkshop,
    ensureAttemptForCurrent,
    saveCurrentChallengeBoard,
  ])

  const rotate = useCallback(() => {
    if (selected) {
      const cell = cellOf(selected.x, selected.y)
      if (cell && cell.kind !== 'wire') {
        ensureAttemptForCurrent()
        engine.updateCell(selected.x, selected.y, { rot: cell.rot === 0 ? 1 : 0 })
      }
    }
    setRot((r) => (r === 0 ? 1 : 0))
  }, [engine, ensureAttemptForCurrent, selected])

  const placeAt = (x: number, y: number, rightButton = false) => {
    const existing = cellOf(x, y)
    if (rightButton || tool === 'erase') {
      if (existing) {
        ensureAttemptForCurrent()
        engine.erase(x, y)
      }
      if (selected && selected.x === x && selected.y === y) setSelected(null)
      return
    }
    if (tool === 'probe') {
      if (existing?.kind === 'wire') {
        ensureAttemptForCurrent()
        engine.setProbe(y * engine.board.w + x)
        setSelected(null)
        flash('Sonda colocada: lee la tensión de ese nodo.')
      } else {
        flash('La sonda va sobre un cable. Colócala en un punto del circuito.')
      }
      return
    }
    if (tool === 'select') {
      if (!existing) {
        setSelected(null)
        return
      }
      setSelected({ x, y })
      if (existing.kind === 'switch') {
        ensureAttemptForCurrent()
        engine.toggleSwitch(x, y)
      }
      return
    }
    if (existing) {
      if (existing.kind === tool && existing.kind !== 'wire') {
        ensureAttemptForCurrent()
        engine.updateCell(x, y, { rot: existing.rot === 0 ? 1 : 0 })
        setRot(existing.rot === 0 ? 1 : 0)
        setSelected({ x, y })
      } else {
        setSelected({ x, y })
      }
      return
    }
    if (
      tool === 'battery' &&
      engine.board.cells.some((candidate) => candidate?.kind === 'battery')
    ) {
      setBatteryLimitOpen(true)
      return
    }
    const cell: Cell = { kind: tool, rot }
    if (tool === 'switch') cell.closed = true
    if (tool === 'resistor') cell.value = resistorValue
    ensureAttemptForCurrent()
    engine.place(x, y, cell)
    if (tool !== 'wire' && modeRef.current === 'challenges') {
      componentPlaced(attemptRef.current.id, tool)
    }
    setSelected({ x, y })
  }

  const dragAt = (x: number, y: number) => {
    const existing = cellOf(x, y)
    if (tool === 'erase') {
      if (existing) {
        ensureAttemptForCurrent()
        engine.erase(x, y)
      }
      return
    }
    if (tool === 'wire' && !existing) {
      ensureAttemptForCurrent()
      engine.place(x, y, { kind: 'wire', rot: 0 })
    }
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (key === 'r') {
        event.preventDefault()
        rotate()
      } else if (key === 'delete' || key === 'backspace') {
        if (selected) {
          engine.erase(selected.x, selected.y)
          setSelected(null)
        }
      } else if (key === 'escape') {
        setSelected(null)
        setTool('select')
      } else if (HOTKEYS[key]) {
        const candidate = HOTKEYS[key]
        const allowedTools =
          mode === 'workshop'
            ? workshopTools(workshopLevel, era === 1 || DEV_ERA1)
            : challengesRef.current[challengeIndex].tools
        const allowed =
          candidate === 'select' ||
          candidate === 'erase' ||
          (allowedTools as readonly string[]).includes(candidate)
        if (allowed) setTool(candidate)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine, selected, rotate, challengeIndex, mode, unlocked, workshopLevel, era])

  // Al cerrar o recargar, damos por terminado el intento y guardamos el taller.
  useEffect(() => {
    const onHide = () => {
      if (modeRef.current === 'challenges') {
        saveChallengeBoard(challengesRef.current[indexRef.current].id, engine.board)
        finishAttemptNow('left')
        pageHidden(challengeRef.current.id)
      } else {
        const next = {
          ...workshopRef.current,
          board: sanitizeBoard(engine.board),
        }
        workshopRef.current = next
        saveWorkshop(next)
      }
    }
    window.addEventListener('pagehide', onHide)
    return () => window.removeEventListener('pagehide', onHide)
  }, [engine, finishAttemptNow])

  // Cualquier cambio del tablero en el taller se persiste en el siguiente ciclo.
  useEffect(
    () =>
      engine.subscribe(() => {
        if (modeRef.current === 'workshop') saveDirtyRef.current = true
        else challengeDirtyRef.current = true
      }),
    [engine],
  )

  const clearBoard = useCallback(() => {
    if (!window.confirm('¿Vaciar el tablero del taller? Las mejoras y las chispas se conservan.')) {
      return
    }
    engine.load([])
    setSelected(null)
    setHover(null)
    saveDirtyRef.current = true
    flash('Tablero vacío. Las mejoras siguen en el taller.')
  }, [engine, flash])

  const selectedCell = selected ? cellOf(selected.x, selected.y) : null
  const selectedReadout = selected
    ? engine.snapshot.readouts[selected.y * engine.board.w + selected.x]
    : null
  const selectedBrightness =
    selected && selectedCell?.kind === 'lamp'
      ? engine.snapshot.brightness[selected.y * engine.board.w + selected.x]
      : 0

  const hoverReadout = hover
    ? engine.snapshot.readouts[hover.y * engine.board.w + hover.x]
    : null
  const burned = engine.board.cells.some((cell) => cell?.kind === 'lamp' && cell.burned)
  const snap = engine.snapshot
  const liveRate = mode === 'workshop' ? productionRateFor(engine.board, snap, workshop) : 0
  const study = getStudy() ?? initialStudy
  const summary = summarize(study, ALL_CHALLENGES.map((challenge) => challenge.id), Date.now())
  const chispas = Math.floor(workshop.chispas)
  const rateLabel = liveRate.toFixed(1).replace('.', ',')

  let status =
    mode === 'workshop'
      ? 'Construye una lámpara estable para producir chispas.'
      : 'Coloca una pila y cierra el camino.'
  let tone = 'idle'
  if (!snap.hasBattery && engine.board.cells.some(Boolean)) {
    status = 'No hay pila: el circuito no tiene fuerza.'
    tone = 'warn'
  }
  if (snap.hasBattery && !snap.shortCircuit && !burned) {
    status = `Corriente ${Math.abs(snap.batteryCurrent).toFixed(3)} A · ${Math.abs(
      snap.batteryPower,
    ).toFixed(2)} W`
    tone = 'live'
  }
  if (burned) {
    status = 'Lámpara fundida. Pulsa Reparar para devolverla.'
    tone = 'danger'
  }
  if (snap.shortCircuit) {
    status = 'Cortocircuito: la pila está entregando demasiada corriente.'
    tone = 'danger'
  }
  if (hover && hoverReadout) {
    status = `Nodo ${hoverReadout.net} · ${Math.abs(hoverReadout.nodeVoltage).toFixed(2)} V`
  }
  if (notice) {
    status = notice
    tone = 'warn'
  }

  const renderStage = (mobile: boolean, overlay: ReactNode) => (
    <section className={mobile ? 'stage mobile-stage' : 'stage'} data-tour="workspace">
      {!mobile && coarse && rotateHint && (
        <div className="rotate-hint" role="status">
          <span>
            Gira {isPhone ? 'el teléfono' : 'la tablet'} en horizontal para ver mejor el tablero.
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setRotateHint(false)}
          >
            Entendido
          </button>
        </div>
      )}

      {coarse && !mobile && (
        <div className="board-tools" aria-label="Vista del tablero">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => changeZoom(-1)}
            disabled={zoom === ZOOM_STEPS[0]}
            aria-label="Alejar tablero"
          >
            −
          </button>
          <span className="board-tools-value">{String(zoom).replace('.', ',')}×</span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => changeZoom(1)}
            disabled={zoom === ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            aria-label="Acercar tablero"
          >
            +
          </button>
          <span className="board-tools-hint">Toca para colocar; toca otra vez para rotar</span>
        </div>
      )}

      {mobile && coarse && (
        <div className="board-zoom-overlay" aria-label="Vista del tablero">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => changeZoom(-1)}
            disabled={zoom === ZOOM_STEPS[0]}
            aria-label="Alejar tablero"
          >
            −
          </button>
          <span className="board-zoom-value">{String(zoom).replace('.', ',')}×</span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => changeZoom(1)}
            disabled={zoom === ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            aria-label="Acercar tablero"
          >
            +
          </button>
        </div>
      )}

      <div className="board-scroll" ref={scrollRef}>
        <div
          className="board-scale"
          style={{
            width: `${boardSide * zoom}px`,
            maxWidth: zoom === 1 ? '100%' : undefined,
          }}
        >
          <div className="board-frame">
            <BoardCanvas
              engine={engine}
              selected={selected}
              coarse={coarse}
              onCellDown={(x, y, button) => placeAt(x, y, button === 2)}
              onCellTap={(x, y) => placeAt(x, y)}
              onCellDrag={dragAt}
              onHover={(cell) =>
                setHover((prev) =>
                  prev?.x === cell?.x && prev?.y === cell?.y ? prev : cell,
                )
              }
            />
          </div>
        </div>
      </div>

      {overlay}

      {!mobile && (
        <div
          className={`statusbar tone-${tone}`}
          style={
            zoom === 1
              ? { width: '100%', maxWidth: `${boardSide}px`, marginInline: 'auto' }
              : undefined
          }
        >
          <span className="status-dot" />
          <span className="status-text">{status}</span>
          <span className="status-meters">
            {mode === 'workshop' && (
              <span>
                <b>{rateLabel}</b> ✦/s
              </span>
            )}
            <span>
              <b>{snap.nodes}</b> nodos
            </span>
            {(mode === 'workshop' ? activeTools.includes('probe') : challengesRef.current[challengeIndex].probe) ? (
              <span>
                <b>
                  {snap.probeVoltage == null ? '—' : Math.abs(snap.probeVoltage).toFixed(2)}
                </b>{' '}
                V sonda
              </span>
            ) : (
              <span>
                <b>{Math.min(1.2, Math.max(...snap.brightness, 0)).toFixed(2)}</b> brillo
              </span>
            )}
          </span>
        </div>
      )}
    </section>
  )

  const mobileTitle =
    mobileTab === 'challenge'
      ? challengesRef.current[challengeIndex].title
      : mobileTab === 'workshop'
        ? 'Taller'
        : mobileTab === 'pieces'
          ? 'Piezas'
          : mobileTab === 'tree'
            ? 'Ruta'
            : 'Más'

  const challengePanel = (
    <ChallengePanel
      challenge={challengesRef.current[challengeIndex]}
      index={challengeIndex}
      total={challengesRef.current.length}
      progress={progressRef.current}
      success={success}
      stats={runStats}
      probeVoltage={snap.probeVoltage}
      batteryCurrent={snap.batteryCurrent}
      unlocked={unlocked}
      workshopUnlocked={workshopUnlocked}
      onWorkshop={enterWorkshop}
      reward={lastReward}
      onNext={() => goTo(challengeIndex + 1)}
      onRestart={() => goTo(challengeIndex, { restart: true, saveCurrent: false })}
      onSelect={goTo}
      onHint={() => hintOpened(attemptRef.current.id, challengesRef.current[challengeIndex].id)}
      onData={() => setDataOpen(true)}
      collapsible={false}
      collapsed={false}
    />
  )

  const workshopPanel = (
    <WorkshopPanel
      workshop={workshop}
      rate={liveRate}
      onBuy={buy}
      onPrestige={doPrestige}
      onChallenges={openChallenges}
      collapsible={false}
      collapsed={false}
    />
  )

  const inspectorPanel = (
    <Inspector
      cell={selectedCell}
      readout={selectedReadout}
      brightness={selectedBrightness}
    />
  )

  const inspectorOverlay = selectedCell ? (
    <div className="inspector-overlay" data-tour="inspector">
      <button
        type="button"
        className="inspector-overlay-close"
        aria-label="Cerrar inspector"
        onClick={() => setSelected(null)}
      >
        ×
      </button>
      {inspectorPanel}
    </div>
  ) : null

  const overlays = (
    <>
      <DataPanel
        open={dataOpen}
        study={study}
        summary={summary}
        titles={TITLES}
        onClose={() => setDataOpen(false)}
        onSurvey={(survey) => {
          submitSurvey(survey)
          force()
        }}
        onReset={() => {
          finishAttemptNow('left')
          clearProgress()
          clearWorkshop()
          clearAllChallengeBoards()
          progressStoreRef.current = emptyProgress()
          resetStudy(studyContext())
          firstLampSeenRef.current = false
          productionSeenRef.current = false
          const freshWorkshop = createWorkshop()
          workshopRef.current = freshWorkshop
          setWorkshop(freshWorkshop)
          modeRef.current = 'challenges'
          setMode('challenges')
          eraRef.current = 0
          challengesRef.current = ERA_CHALLENGES[0]
          setEra(0)
          setUnlocked(0)
          setDataOpen(false)
          setSuccessOpen(false)
          setTreeOpen(false)
          resetIntro()
          resetTour()
          tourDismissedRef.current = false
          setTourOpen(false)
          setTourStep(0)
          setIntroFirstTime(true)
          setIntroOpen(true)
          challengeDirtyRef.current = false
          goTo(0, { restart: true, saveCurrent: false, startAttempt: false })
        }}
      />

      <SuccessModal
        open={successOpen}
        challenge={challengesRef.current[challengeIndex]}
        index={challengeIndex}
        total={challengesRef.current.length}
        stats={runStats}
        reward={lastReward}
        workshopUnlocked={workshopUnlocked}
        onNext={() => {
          setSuccessOpen(false)
          goTo(challengeIndex + 1)
        }}
        onWorkshop={() => {
          setSuccessOpen(false)
          enterWorkshop()
        }}
        onData={() => {
          setSuccessOpen(false)
          setDataOpen(true)
        }}
        onClose={() => setSuccessOpen(false)}
      />

      <PrestigeModal
        open={prestigeOpen}
        patents={workshop.patents}
        onClose={() => setPrestigeOpen(false)}
      />

      <BatteryLimitModal
        open={batteryLimitOpen}
        onClose={() => setBatteryLimitOpen(false)}
      />

      <IntroSplash
        open={introOpen}
        firstTime={introFirstTime}
        onStart={closeIntro}
        onTour={handleIntroTour}
      />

      {treeOpen && (
        <div className="route-screen" role="dialog" aria-modal="true" aria-label="Ruta de desarrollo">
          <div className="route-screen-inner">
            <DevelopmentPanel
              patents={workshop.patents}
              patentProgress={patentProgress(workshop)}
              points={availableDevelopmentPoints(progressStoreRef.current, workshop.patents)}
              unlockedNodes={progressStoreRef.current.development.unlockedNodes}
              era={era}
              onUnlockTransistor={unlockTransistor}
              onEnterEra1={() => enterEra(1)}
              onEnterEra0={() => enterEra(0)}
              onClose={() => setTreeOpen(false)}
            />
          </div>
        </div>
      )}

      <TourOverlay
        open={tourOpen}
        steps={tourSteps}
        index={tourStep}
        onPrev={() => setTourStep((step) => Math.max(0, step - 1))}
        onNext={() => setTourStep((step) => Math.min(tourSteps.length - 1, step + 1))}
        onFinish={finishTour}
        onSkip={finishTour}
      />
    </>
  )

  if (isPhone) {
    return (
      <div className="app mobile-app">
        <main className="mobile-workspace">{renderStage(true, inspectorOverlay)}</main>

        <MobileDock
          activeTab={mobileTab}
          expanded={dockExpanded}
          title={mobileTitle}
          status={mobileTab === 'challenge' ? challengesRef.current[challengeIndex].tagline : status}
          tone={mobileTab === 'challenge' ? 'idle' : tone}
          titleIsChallenge={mobileTab === 'challenge'}
          chispas={chispas}
          rateLabel={rateLabel}
          workshopUnlocked={workshopUnlocked}
          onTab={openMobileTab}
          onToggleExpanded={() => setDockExpanded((value) => !value)}
        >
          {mobileTab === 'challenge' && challengePanel}
          {mobileTab === 'workshop' &&
            (workshopUnlocked ? (
              workshopPanel
            ) : (
              <p className="mobile-locked">
                Completa el primer reto para desbloquear el taller.
              </p>
            ))}
          {mobileTab === 'pieces' && (
            <div className="mobile-pieces">
              <Palette
                tools={activeTools}
                tool={tool}
                coarse={coarse}
                onTool={chooseTool}
                onRotate={rotate}
                resistorValue={resistorValue}
                onResistorValue={setResistorValue}
              />
            </div>
          )}
          {mobileTab === 'more' && (
            <div className="mobile-more" data-tour="mobile-more">
              <button
                type="button"
                className="mobile-more-card"
                onClick={() => setDataOpen(true)}
              >
                <b>Datos del playtest</b>
                <span>Métricas, encuesta y descarga del JSON.</span>
              </button>
              <button type="button" className="mobile-more-card" onClick={openIntro}>
                <b>Cómo jugar</b>
                <span>Vuelve a abrir la presentación y el objetivo.</span>
              </button>
              <button
                type="button"
                className="mobile-more-card"
                onClick={() => {
                  if (modeRef.current === 'challenges') ensureAttemptForCurrent()
                  engine.repair()
                }}
              >
                <b>Reparar lámparas</b>
                <span>Devuelve la vida a las lámparas fundidas.</span>
              </button>
              <button
                type="button"
                className="mobile-more-card danger"
                onClick={() => {
                  if (modeRef.current === 'workshop') {
                    clearBoard()
                  } else {
                    setDataOpen(false)
                    goTo(challengeIndex, { restart: true, saveCurrent: false })
                  }
                }}
              >
                <b>{mode === 'workshop' ? 'Limpiar tablero' : 'Reiniciar reto'}</b>
                <span>
                  {mode === 'workshop'
                    ? 'Vacía el taller conservando mejoras y chispas.'
                    : 'Empieza este reto desde cero.'}
                </span>
              </button>
            </div>
          )}
        </MobileDock>

        {overlays}
      </div>
    )
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          CORRIENTE<span className="brand-dot">_</span>
        </div>
        <div className="era-chip">{era === 1 ? 'Era 1 · Transistor' : 'Era 0 · Electricidad'}</div>
        {workshopUnlocked && (
          <nav className="mode-nav" aria-label="Modo de juego">
            <button
              type="button"
              className={`mode-btn ${mode === 'challenges' ? 'is-active' : ''}`}
              onClick={openChallenges}
            >
              Retos
            </button>
            <button
              type="button"
              className={`mode-btn ${mode === 'workshop' ? 'is-active' : ''}`}
              onClick={enterWorkshop}
            >
              Taller
            </button>
          </nav>
        )}
        <div className="topbar-spacer" />
        {workshopUnlocked && (
          <div className={`resource-chip ${mode === 'workshop' ? 'is-live' : ''}`}>
            <span className="resource-icon">✦</span>
            <b>{chispas}</b>
            <span className="resource-rate">
              {mode === 'workshop' ? `+${rateLabel}/s` : 'en pausa'}
            </span>
          </div>
        )}
        <button
          type="button"
          className="btn btn-ghost intro-help"
          aria-label="Cómo jugar"
          title="Cómo jugar"
          onClick={openIntro}
        >
          ?
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          data-tour="tree-open"
          onClick={() => setTreeOpen(true)}
        >
          Ruta
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setDataOpen(true)}>
          Datos
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            if (modeRef.current === 'challenges') ensureAttemptForCurrent()
            engine.repair()
          }}
        >
          Reparar
        </button>
        {mode === 'workshop' ? (
          <button type="button" className="btn btn-ghost" onClick={clearBoard}>
            Limpiar
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() =>
              goTo(challengeIndex, { restart: true, saveCurrent: false })
            }
          >
            Reiniciar
          </button>
        )}
      </header>

      <main className="main">
        <Palette
          tools={activeTools}
          tool={tool}
          coarse={coarse}
          onTool={chooseTool}
          onRotate={rotate}
          resistorValue={resistorValue}
          onResistorValue={setResistorValue}
        />

        {renderStage(false, inspectorOverlay)}

        <aside className="sidebar">
          {mode === 'workshop' ? workshopPanel : challengePanel}
        </aside>
      </main>

      {overlays}
    </div>
  )
}

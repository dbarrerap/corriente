/**
 * Almacenamiento local del playtest. Sin red: un único estudio por navegador
 * en `localStorage`. El modelo vive en `study.ts`; aquí solo está el pegamento
 * con el navegador y el ciclo de vida de la sesión.
 */

import {
  closeActiveAttempts,
  createStudy,
  hasEvent,
  logEvent,
  noteFirstLamp,
  noteHint,
  notePageHide,
  notePlacement,
  parseStudy,
  recordSurvey,
  startAttempt,
  finishAttempt,
  touchStudy,
  type AttemptOutcome,
  type StudyContext,
  type StudyRecord,
  type Survey,
} from './study'

const KEY = 'corriente.study.v2'

let cached: StudyRecord | null = null
let loaded = false
let initialized = false

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readFromStorage(): StudyRecord | null {
  const store = storage()
  if (!store) return null
  try {
    return parseStudy(store.getItem(KEY))
  } catch {
    return null
  }
}

function write(study: StudyRecord): void {
  cached = study
  const store = storage()
  if (!store) return
  try {
    store.setItem(KEY, JSON.stringify(study))
  } catch {
    // Cuota llena o modo privado: seguimos con la copia en memoria.
  }
}

function update(fn: (study: StudyRecord) => StudyRecord): StudyRecord | null {
  const current = getStudy()
  if (!current) return null
  const next = fn(current)
  if (next !== current) write(next)
  return next
}

function makeId(): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && 'randomUUID' in cryptoApi) return cryptoApi.randomUUID()
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function studyContext(): StudyContext {
  return {
    language: typeof navigator !== 'undefined' ? navigator.language : 'es',
    timezone:
      typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC'
        : 'UTC',
    viewport:
      typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
    userAgent:
      typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : 'unknown',
  }
}

export function getStudy(): StudyRecord | null {
  if (!loaded) {
    cached = readFromStorage()
    loaded = true
  }
  return cached
}

export function studySnapshot(): StudyRecord | null {
  return getStudy()
}

/**
 * Carga el estudio o crea uno nuevo. Es idempotente dentro de la misma carga
 * de página para que StrictMode no duplique `session_start`.
 */
export function initStudy(
  context: StudyContext = studyContext(),
  now = Date.now(),
): StudyRecord {
  if (initialized && cached) return touchStudy(cached, now)
  initialized = true

  let study = getStudy()
  if (!study) {
    study = createStudy(now, context, makeId())
  } else {
    study = closeActiveAttempts(study, now)
    study = logEvent(study, 'session_resume', now)
    study = touchStudy(study, now)
  }
  write(study)
  return study
}

export function resetStudy(context: StudyContext = studyContext(), now = Date.now()): StudyRecord {
  const study = createStudy(now, context, makeId())
  initialized = true
  write(study)
  try {
    // Limpia también la telemetría de la versión anterior, si existía.
    window.localStorage.removeItem('corriente.runs.v1')
  } catch {
    // Nada que hacer.
  }
  return study
}

export function beginAttempt(challenge: string, index: number, now = Date.now()): string {
  let id = ''
  update((study) => {
    const result = startAttempt(study, challenge, index, now)
    id = result.attempt.id
    return result.study
  })
  return id
}

export function endAttempt(
  attemptId: string,
  outcome: Exclude<AttemptOutcome, 'active'>,
  seconds: number,
  burns: number,
  now = Date.now(),
): void {
  if (!attemptId) return
  update((study) => finishAttempt(study, attemptId, now, outcome, { seconds, burns }))
}

export function hintOpened(attemptId: string, challenge: string, now = Date.now()): void {
  update((study) => noteHint(study, attemptId, challenge, now))
}

export function componentPlaced(attemptId: string, kind: string, now = Date.now()): void {
  update((study) => notePlacement(study, attemptId, kind, now))
}

export function firstLampAlreadySeen(): boolean {
  return Boolean(getStudy()?.events.some((event) => event.type === 'first_lamp_lit'))
}

export function firstLampLit(challenge: string, now = Date.now()): void {
  update((study) => noteFirstLamp(study, challenge, now))
}

export function pageHidden(challenge: string, now = Date.now()): void {
  update((study) => notePageHide(study, challenge, now))
}

export function submitSurvey(survey: Omit<Survey, 'at'>, now = Date.now()): void {
  update((study) => recordSurvey(study, survey, now))
}

export function workshopEntered(now = Date.now()): void {
  update((study) => logEvent(study, 'workshop_enter', now))
}

export function workshopLeft(now = Date.now()): void {
  update((study) => logEvent(study, 'workshop_leave', now))
}

export function productionStarted(rate: number, now = Date.now()): void {
  update((study) =>
    hasEvent(study, 'production_start')
      ? study
      : logEvent(study, 'production_start', now, { data: { rate: Math.round(rate * 100) / 100 } }),
  )
}

export function upgradeBought(
  id: string,
  level: number,
  cost: number,
  rateAfter: number,
  now = Date.now(),
): void {
  update((study) =>
    logEvent(study, 'upgrade_buy', now, {
      data: { id, level, cost, rate: Math.round(rateAfter * 100) / 100 },
    }),
  )
}

export function prestigeDone(
  patents: number,
  runEarned: number,
  rateBefore: number,
  now = Date.now(),
): void {
  update((study) =>
    logEvent(study, 'prestige', now, {
      data: {
        patents,
        runEarned: Math.round(runEarned),
        rate: Math.round(rateBefore * 100) / 100,
      },
    }),
  )
}

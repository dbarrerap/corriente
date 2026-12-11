/**
 * Modelo de datos del playtest. Es puro (sin DOM ni localStorage) para poder
 * testearlo y para que el día de mañana se pueda enviar a un backend sin
 * cambiar la lógica: solo el transporte.
 *
 * Un "estudio" es un tester. Un "intento" es una visita a un reto, desde que
 * se abre hasta que se completa, se reinicia o se cambia de reto.
 */

export const STUDY_VERSION = 2

/** Máximo de eventos que guardamos para no crecer sin límite. */
const MAX_EVENTS = 4000

export type AttemptOutcome = 'active' | 'completed' | 'switched' | 'restarted' | 'left'

export interface Survey {
  clarity: number
  fun: number
  comment: string
  at: number
}

export interface StudyContext {
  language: string
  timezone: string
  viewport: string
  userAgent: string
}

export type StudyEventType =
  | 'session_start'
  | 'session_resume'
  | 'challenge_start'
  | 'attempt_end'
  | 'challenge_complete'
  | 'hint_open'
  | 'component_place'
  | 'first_component'
  | 'first_lamp_lit'
  | 'page_hide'
  | 'survey_submit'
  | 'workshop_enter'
  | 'workshop_leave'
  | 'production_start'
  | 'upgrade_buy'
  | 'prestige'

export type StudyData = Record<string, string | number | boolean | null>

export interface StudyEvent {
  type: StudyEventType
  /** Instante absoluto, en milisegundos. */
  at: number
  /** Segundos desde el inicio del estudio. */
  elapsed: number
  challenge?: string
  attempt?: string
  data?: StudyData
}

export interface AttemptRecord {
  id: string
  challenge: string
  index: number
  startedAt: number
  endedAt: number | null
  seconds: number | null
  completed: boolean
  outcome: AttemptOutcome
  burns: number
  hints: number
  placements: number
}

export interface StudyRecord {
  version: number
  id: string
  startedAt: number
  lastSeenAt: number
  context: StudyContext
  events: StudyEvent[]
  attempts: AttemptRecord[]
  survey: Survey | null
}

export interface ChallengeSummary {
  id: string
  attempts: number
  completions: number
  bestSeconds: number | null
  medianSeconds: number | null
  burns: number
  hints: number
  restarts: number
}

export interface StudySummary {
  totalSeconds: number
  firstLampSeconds: number | null
  firstChallengeSeconds: number | null
  firstWorkshopSeconds: number | null
  firstProductionSeconds: number | null
  firstUpgradeSeconds: number | null
  firstPatentSeconds: number | null
  /** Retos distintos con al menos una victoria. */
  completedChallenges: number
  burns: number
  hints: number
  restarts: number
  upgrades: number
  patents: number
  perChallenge: ChallengeSummary[]
  survey: Survey | null
}

export interface EventInfo {
  challenge?: string
  attempt?: string
  data?: StudyData
}

const round1 = (n: number) => Math.round(n * 10) / 10

export function elapsedSeconds(study: StudyRecord, now: number): number {
  return Math.max(0, (now - study.startedAt) / 1000)
}

export function logEvent(
  study: StudyRecord,
  type: StudyEventType,
  now: number,
  info: EventInfo = {},
): StudyRecord {
  const event: StudyEvent = {
    type,
    at: now,
    elapsed: round1(elapsedSeconds(study, now)),
    ...info,
  }
  return {
    ...study,
    lastSeenAt: now,
    events: [...study.events, event].slice(-MAX_EVENTS),
  }
}

export function hasEvent(study: StudyRecord, type: StudyEventType): boolean {
  return study.events.some((event) => event.type === type)
}

export function createStudy(now: number, context: StudyContext, id: string): StudyRecord {
  const base: StudyRecord = {
    version: STUDY_VERSION,
    id,
    startedAt: now,
    lastSeenAt: now,
    context,
    events: [],
    attempts: [],
    survey: null,
  }
  return logEvent(base, 'session_start', now)
}

export function touchStudy(study: StudyRecord, now: number): StudyRecord {
  return { ...study, lastSeenAt: now }
}

/** Cierra intentos que quedaron abiertos por un cierre de pestaña o un fallo. */
export function closeActiveAttempts(study: StudyRecord, now: number): StudyRecord {
  const open = study.attempts.filter((attempt) => attempt.outcome === 'active')
  if (open.length === 0) return study
  // Usamos lastSeenAt y no `now` para no contar el tiempo con la pestaña cerrada.
  const endedAt = Math.min(now, Math.max(study.lastSeenAt, study.startedAt))
  let next: StudyRecord = {
    ...study,
    attempts: study.attempts.map((attempt) =>
      attempt.outcome === 'active'
        ? {
            ...attempt,
            outcome: 'left',
            endedAt,
            seconds: round1(Math.max(0, (endedAt - attempt.startedAt) / 1000)),
          }
        : attempt,
    ),
  }
  for (const attempt of open) {
    next = logEvent(next, 'attempt_end', endedAt, {
      challenge: attempt.challenge,
      attempt: attempt.id,
      data: { outcome: 'left', seconds: round1(Math.max(0, (endedAt - attempt.startedAt) / 1000)) },
    })
  }
  return next
}

export function startAttempt(
  study: StudyRecord,
  challenge: string,
  index: number,
  now: number,
): { study: StudyRecord; attempt: AttemptRecord } {
  const attempt: AttemptRecord = {
    id: `a${study.attempts.length + 1}`,
    challenge,
    index,
    startedAt: now,
    endedAt: null,
    seconds: null,
    completed: false,
    outcome: 'active',
    burns: 0,
    hints: 0,
    placements: 0,
  }
  const withAttempt: StudyRecord = { ...study, attempts: [...study.attempts, attempt] }
  return {
    study: logEvent(withAttempt, 'challenge_start', now, {
      challenge,
      attempt: attempt.id,
      data: { index },
    }),
    attempt,
  }
}

export interface FinishPatch {
  seconds: number
  burns: number
}

export function finishAttempt(
  study: StudyRecord,
  attemptId: string,
  now: number,
  outcome: Exclude<AttemptOutcome, 'active'>,
  patch: FinishPatch,
): StudyRecord {
  const attempt = study.attempts.find((item) => item.id === attemptId)
  if (!attempt || attempt.outcome !== 'active') return study

  const seconds = round1(Math.max(0, patch.seconds))
  const burns = Math.max(0, Math.round(patch.burns))
  const completed = outcome === 'completed'
  const updated: AttemptRecord = {
    ...attempt,
    endedAt: now,
    seconds,
    completed,
    outcome,
    burns,
  }
  let next: StudyRecord = {
    ...study,
    attempts: study.attempts.map((item) => (item.id === attemptId ? updated : item)),
  }
  next = logEvent(next, 'attempt_end', now, {
    challenge: attempt.challenge,
    attempt: attempt.id,
    data: {
      outcome,
      seconds,
      burns,
      hints: attempt.hints,
      placements: attempt.placements,
    },
  })
  if (completed) {
    next = logEvent(next, 'challenge_complete', now, {
      challenge: attempt.challenge,
      attempt: attempt.id,
      data: { seconds, burns, hints: attempt.hints, placements: attempt.placements },
    })
  }
  return next
}

export function noteHint(
  study: StudyRecord,
  attemptId: string,
  challenge: string,
  now: number,
): StudyRecord {
  const attempt = study.attempts.find((item) => item.id === attemptId && item.outcome === 'active')
  const withCount: StudyRecord = attempt
    ? {
        ...study,
        attempts: study.attempts.map((item) =>
          item.id === attemptId ? { ...item, hints: item.hints + 1 } : item,
        ),
      }
    : study
  return logEvent(withCount, 'hint_open', now, { challenge, attempt: attemptId || undefined })
}

export function notePlacement(
  study: StudyRecord,
  attemptId: string,
  kind: string,
  now: number,
): StudyRecord {
  const attempt = study.attempts.find((item) => item.id === attemptId && item.outcome === 'active')
  const withCount: StudyRecord = attempt
    ? {
        ...study,
        attempts: study.attempts.map((item) =>
          item.id === attemptId ? { ...item, placements: item.placements + 1 } : item,
        ),
      }
    : study
  let next = logEvent(withCount, 'component_place', now, {
    challenge: attempt?.challenge,
    attempt: attemptId || undefined,
    data: { kind },
  })
  if (!hasEvent(next, 'first_component')) {
    next = logEvent(next, 'first_component', now, {
      challenge: attempt?.challenge,
      attempt: attemptId || undefined,
      data: { kind },
    })
  }
  return next
}

export function noteFirstLamp(study: StudyRecord, challenge: string, now: number): StudyRecord {
  if (hasEvent(study, 'first_lamp_lit')) return study
  return logEvent(study, 'first_lamp_lit', now, { challenge })
}

export function notePageHide(study: StudyRecord, challenge: string, now: number): StudyRecord {
  return logEvent(study, 'page_hide', now, { challenge })
}

export function recordSurvey(study: StudyRecord, survey: Omit<Survey, 'at'>, now: number): StudyRecord {
  const full: Survey = {
    clarity: clampRating(survey.clarity),
    fun: clampRating(survey.fun),
    comment: survey.comment.slice(0, 600),
    at: now,
  }
  return logEvent({ ...study, survey: full }, 'survey_submit', now, {
    data: { clarity: full.clarity, fun: full.fun, comment: full.comment },
  })
}

export function clampRating(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.max(1, Math.min(5, Math.round(value)))
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const value =
    sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
  return round1(value)
}

export function summarize(
  study: StudyRecord,
  challengeIds: string[],
  now = study.lastSeenAt,
): StudySummary {
  const perChallenge = challengeIds.map((id): ChallengeSummary => {
    const attempts = study.attempts.filter((attempt) => attempt.challenge === id)
    const completed = attempts.filter(
      (attempt): attempt is AttemptRecord & { seconds: number } =>
        attempt.completed && attempt.seconds !== null,
    )
    const times = completed.map((attempt) => attempt.seconds)
    return {
      id,
      attempts: attempts.length,
      completions: completed.length,
      bestSeconds: times.length > 0 ? Math.min(...times) : null,
      medianSeconds: median(times),
      burns: attempts.reduce((total, attempt) => total + attempt.burns, 0),
      hints: attempts.reduce((total, attempt) => total + attempt.hints, 0),
      restarts: attempts.filter((attempt) => attempt.outcome === 'restarted').length,
    }
  })

  const firstLamp = study.events.find((event) => event.type === 'first_lamp_lit')
  const firstChallenge = study.events.find((event) => event.type === 'challenge_complete')
  const firstWorkshop = study.events.find((event) => event.type === 'workshop_enter')
  const firstProduction = study.events.find((event) => event.type === 'production_start')
  const firstUpgrade = study.events.find((event) => event.type === 'upgrade_buy')
  const firstPatent = study.events.find((event) => event.type === 'prestige')
  const upgradeEvents = study.events.filter((event) => event.type === 'upgrade_buy')
  const patentEvents = study.events.filter((event) => event.type === 'prestige')
  const lastPatent = patentEvents[patentEvents.length - 1]

  return {
    totalSeconds: round1(elapsedSeconds(study, now)),
    firstLampSeconds: firstLamp ? round1(firstLamp.elapsed) : null,
    firstChallengeSeconds: firstChallenge ? round1(firstChallenge.elapsed) : null,
    firstWorkshopSeconds: firstWorkshop ? round1(firstWorkshop.elapsed) : null,
    firstProductionSeconds: firstProduction ? round1(firstProduction.elapsed) : null,
    firstUpgradeSeconds: firstUpgrade ? round1(firstUpgrade.elapsed) : null,
    firstPatentSeconds: firstPatent ? round1(firstPatent.elapsed) : null,
    completedChallenges: perChallenge.filter((row) => row.completions > 0).length,
    burns: perChallenge.reduce((total, row) => total + row.burns, 0),
    hints: perChallenge.reduce((total, row) => total + row.hints, 0),
    restarts: perChallenge.reduce((total, row) => total + row.restarts, 0),
    upgrades: upgradeEvents.length,
    patents: lastPatent ? Number(lastPatent.data?.patents ?? 0) : 0,
    perChallenge,
    survey: study.survey,
  }
}

export function formatSeconds(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  if (value < 60) return `${value.toFixed(1)} s`
  const minutes = Math.floor(value / 60)
  const seconds = Math.round(value % 60)
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function serializeStudy(study: StudyRecord): string {
  return JSON.stringify(study, null, 2)
}

export function parseStudy(raw: string | null): StudyRecord | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<StudyRecord> | null
    if (!parsed || parsed.version !== STUDY_VERSION) return null
    if (typeof parsed.id !== 'string' || typeof parsed.startedAt !== 'number') return null
    if (!Array.isArray(parsed.events) || !Array.isArray(parsed.attempts)) return null
    return parsed as StudyRecord
  } catch {
    return null
  }
}

import { describe, expect, it } from 'vitest'
import {
  closeActiveAttempts,
  createStudy,
  finishAttempt,
  formatSeconds,
  hasEvent,
  logEvent,
  median,
  noteFirstLamp,
  noteHint,
  notePlacement,
  parseStudy,
  recordSurvey,
  serializeStudy,
  startAttempt,
  summarize,
  type StudyContext,
} from '../src/game/study'
import {
  emptyProgress,
  recordCompletion,
  touchIndex,
} from '../src/game/progress'

const CONTEXT: StudyContext = {
  language: 'es-ES',
  timezone: 'Europe/Madrid',
  viewport: '1440x900',
  userAgent: 'test',
}

const IDS = ['uno', 'dos', 'tres']

function studyAt(now = 1000) {
  return createStudy(now, CONTEXT, 'sesion-1')
}

describe('modelo del playtest', () => {
  it('crea la sesión con su evento inicial', () => {
    const study = studyAt()
    expect(study.id).toBe('sesion-1')
    expect(study.events).toHaveLength(1)
    expect(study.events[0]!.type).toBe('session_start')
    expect(study.attempts).toHaveLength(0)
  })

  it('registra un intento completado y lo resume', () => {
    let study = studyAt(1000)
    const started = startAttempt(study, 'uno', 0, 2000)
    study = started.study
    study = noteHint(study, started.attempt.id, 'uno', 3000)
    study = notePlacement(study, started.attempt.id, 'battery', 4000)
    study = finishAttempt(study, started.attempt.id, 12000, 'completed', {
      seconds: 10,
      burns: 2,
    })

    const summary = summarize(study, IDS)
    const row = summary.perChallenge[0]!
    expect(row.attempts).toBe(1)
    expect(row.completions).toBe(1)
    expect(row.bestSeconds).toBe(10)
    expect(row.medianSeconds).toBe(10)
    expect(row.burns).toBe(2)
    expect(row.hints).toBe(1)
    expect(summary.completedChallenges).toBe(1)
    expect(summary.firstChallengeSeconds).toBe(11)
    expect(study.attempts[0]!.outcome).toBe('completed')
    expect(hasEvent(study, 'challenge_complete')).toBe(true)
    expect(hasEvent(study, 'attempt_end')).toBe(true)
  })

  it('cuenta reinicios e intentos abandonados sin contarlos como victoria', () => {
    let study = studyAt()
    const first = startAttempt(study, 'dos', 1, 2000)
    study = finishAttempt(first.study, first.attempt.id, 5000, 'restarted', {
      seconds: 3,
      burns: 1,
    })
    const second = startAttempt(study, 'dos', 1, 6000)
    study = finishAttempt(second.study, second.attempt.id, 8000, 'switched', {
      seconds: 2,
      burns: 0,
    })

    const row = summarize(study, IDS).perChallenge[1]!
    expect(row.attempts).toBe(2)
    expect(row.completions).toBe(0)
    expect(row.bestSeconds).toBeNull()
    expect(row.burns).toBe(1)
    expect(row.restarts).toBe(1)
  })

  it('solo registra el primer componente y el primer brillo una vez', () => {
    let study = studyAt()
    const started = startAttempt(study, 'uno', 0, 2000)
    study = notePlacement(started.study, started.attempt.id, 'battery', 3000)
    study = notePlacement(study, started.attempt.id, 'wire', 3100)
    study = noteFirstLamp(study, 'uno', 4000)
    study = noteFirstLamp(study, 'dos', 9000)
    expect(study.events.filter((event) => event.type === 'first_component')).toHaveLength(1)
    expect(study.events.filter((event) => event.type === 'first_lamp_lit')).toHaveLength(1)
    expect(summarize(study, IDS).firstLampSeconds).toBe(3)
  })

  it('calcula la mediana con par, impar y vacío', () => {
    expect(median([])).toBeNull()
    expect(median([30, 10, 20])).toBe(20)
    expect(median([30, 10, 20, 40])).toBe(25)
  })

  it('cierra un intento abierto al retomar la sesión', () => {
    let study = studyAt(1000)
    const started = startAttempt(study, 'uno', 0, 2000)
    study = noteHint(started.study, started.attempt.id, 'uno', 3000)
    study = closeActiveAttempts(study, 60000)
    const attempt = study.attempts[0]!
    expect(attempt.outcome).toBe('left')
    expect(attempt.endedAt).toBe(3000)
    expect(attempt.seconds).toBe(1)
    expect(study.events.some((event) => event.type === 'attempt_end')).toBe(true)
  })

  it('guarda la encuesta con valores acotados y comentario recortado', () => {
    let study = studyAt()
    study = recordSurvey(study, { clarity: 9, fun: 0, comment: 'x'.repeat(700) }, 2000)
    expect(study.survey!.clarity).toBe(5)
    expect(study.survey!.fun).toBe(1)
    expect(study.survey!.comment).toHaveLength(600)
  })

  it('serializa y recupera el estudio', () => {
    let study = studyAt()
    study = logEvent(study, 'page_hide', 2000, { challenge: 'uno' })
    const raw = serializeStudy(study)
    const parsed = parseStudy(raw)
    expect(parsed).not.toBeNull()
    expect(parsed!.id).toBe(study.id)
    expect(parsed!.events).toHaveLength(study.events.length)
    expect(parseStudy('{mal}')).toBeNull()
    expect(parseStudy('{"version":1}')).toBeNull()
  })

  it('formatea tiempos cortos y largos', () => {
    expect(formatSeconds(null)).toBe('—')
    expect(formatSeconds(9.44)).toBe('9.4 s')
    expect(formatSeconds(65)).toBe('1:05')
  })
})

describe('progreso persistente', () => {
  it('desbloquea el siguiente reto y guarda el mejor tiempo', () => {
    let progress = emptyProgress()
    progress = recordCompletion(progress, 'uno', 0, 12, 1, 6)
    expect(progress.unlocked).toBe(1)
    expect(progress.lastIndex).toBe(1)
    expect(progress.best['uno']!.seconds).toBe(12)

    progress = recordCompletion(progress, 'uno', 0, 20, 3, 6)
    expect(progress.best['uno']!.seconds).toBe(12)

    progress = recordCompletion(progress, 'uno', 0, 8, 0, 6)
    expect(progress.best['uno']!.seconds).toBe(8)
    expect(progress.best['uno']!.burns).toBe(0)
  })

  it('no pasa del último reto', () => {
    let progress = emptyProgress()
    progress = recordCompletion(progress, 'seis', 5, 5, 0, 6)
    expect(progress.unlocked).toBe(5)
    expect(progress.lastIndex).toBe(5)
  })

  it('recuerda el último reto abierto', () => {
    const progress = touchIndex(emptyProgress(), 3)
    expect(progress.lastIndex).toBe(3)
    expect(progress.unlocked).toBe(0)
  })
})

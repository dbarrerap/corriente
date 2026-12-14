import type { Challenge } from '../game/challenges'

interface Props {
  challenge: Challenge
  index: number
  total: number
  progress: number
  success: boolean
  stats: { seconds: number; burns: number } | null
  probeVoltage: number | null
  batteryCurrent: number
  onNext: () => void
  onRestart: () => void
  onSelect: (index: number) => void
  onHint: () => void
  onData: () => void
  unlocked: number
  workshopUnlocked?: boolean
  onWorkshop?: () => void
  reward?: number | null
  collapsible?: boolean
  collapsed?: boolean
  onToggle?: () => void
}

export default function ChallengePanel({
  challenge,
  index,
  total,
  progress,
  success,
  stats,
  probeVoltage,
  batteryCurrent,
  onNext,
  onRestart,
  onSelect,
  onHint,
  onData,
  unlocked,
  workshopUnlocked,
  onWorkshop,
  reward,
  collapsible,
  collapsed,
  onToggle,
}: Props) {
  const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100)

  return (
    <section className={`panel challenge ${success ? 'is-success' : ''} ${collapsed ? 'is-collapsed' : ''}`} data-tour="mode-panel">
      <div
        className={`challenge-head ${collapsible ? 'is-collapsible' : ''}`}
        role={collapsible ? 'button' : undefined}
        tabIndex={collapsible ? 0 : undefined}
        aria-expanded={collapsible ? !collapsed : undefined}
        aria-label={collapsible ? (collapsed ? 'Expandir reto' : 'Colapsar reto') : undefined}
        onClick={collapsible ? onToggle : undefined}
        onKeyDown={
          collapsible
            ? (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onToggle?.()
                }
              }
            : undefined
        }
      >
        <div className="challenge-head-main">
          <span className="challenge-index">Reto {String(index + 1).padStart(2, '0')}</span>
          <h2>{challenge.title}</h2>
          <p className="tagline">{challenge.tagline}</p>
        </div>
        <div
          className="challenge-dots"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {Array.from({ length: total }, (_, i) => (
            <button
              key={i}
              type="button"
              className={`dot ${i === index ? 'is-current' : ''} ${i <= unlocked ? 'is-open' : ''}`}
              disabled={i > unlocked}
              onClick={() => onSelect(i)}
              aria-label={`Reto ${i + 1}`}
            />
          ))}
        </div>
      </div>
      {!collapsed && (
        <>
      <p className="brief">{challenge.brief}</p>

      <div className="objective">
        <span className="objective-label">Objetivo</span>
        <span>{challenge.objective}</span>
      </div>

      <dl className="specs">
        {challenge.specs.map((spec) => (
          <div key={spec}>
            <dt>·</dt>
            <dd>{spec}</dd>
          </div>
        ))}
      </dl>

      {challenge.probe && (
        <div className="probe-readout">
          <div
            className={`probe-line ${probeVoltage != null && probeVoltage >= challenge.probe.min && probeVoltage <= challenge.probe.max ? 'is-ok' : 'is-bad'}`}
          >
            <span className="probe-label">Sonda</span>
            <span className="probe-value">
              {probeVoltage == null ? 'sin colocar' : `${Math.abs(probeVoltage).toFixed(2)} V`}
            </span>
            <span className="probe-target">
              objetivo {challenge.probe.min.toFixed(1)}–{challenge.probe.max.toFixed(1)} V
            </span>
          </div>
          {challenge.maxCurrent != null && (
            <div
              className={`probe-line ${Math.abs(batteryCurrent) <= challenge.maxCurrent ? 'is-ok' : 'is-bad'}`}
            >
              <span className="probe-label">Pila</span>
              <span className="probe-value">
                {Math.abs(batteryCurrent) >= 1
                  ? `${Math.abs(batteryCurrent).toFixed(2)} A`
                  : `${Math.round(Math.abs(batteryCurrent) * 1000)} mA`}
              </span>
              <span className="probe-target">
                máximo {Math.round(challenge.maxCurrent * 1000)} mA
              </span>
            </div>
          )}
        </div>
      )}

      {success ? (
        <div className="success-box">
          <strong>Reto completado</strong>
          <span>{challenge.successNote ?? 'El circuito se comporta como debe.'}</span>
          {stats && (
            <span className="run-stats">
              {stats.seconds.toFixed(1)} s
              {stats.burns > 0 ? ` · ${stats.burns} lámpara${stats.burns > 1 ? 's' : ''} fundida${stats.burns > 1 ? 's' : ''}` : ' · sin fundir nada'}
            </span>
          )}
          {typeof reward === 'number' && reward > 0 && (
            <span className="reward-chip">+{reward} ✦ al taller</span>
          )}
          {index + 1 < total ? (
            <button type="button" className="btn btn-primary" onClick={onNext}>
              Siguiente reto →
            </button>
          ) : (
            <>
              <span className="muted small">
                Fin de la era 0. El taller sigue produciendo y la era 1 espera en el expediente.
              </span>
              <button type="button" className="btn btn-primary" onClick={onData}>
                Terminar y enviar datos →
              </button>
            </>
          )}
          {workshopUnlocked && onWorkshop && (
            <button type="button" className="btn btn-ghost" onClick={onWorkshop}>
              Ir al taller ✦
            </button>
          )}
        </div>
      ) : (
        <div className="stability">
          <div className="bar">
            <div className="bar-fill" style={{ width: `${pct}%` }} />
          </div>
          <span className="small muted">
            {pct === 0 ? 'Sin cumplir el objetivo' : pct < 100 ? 'Estabilizando…' : 'Listo'}
          </span>
        </div>
      )}

      <details
        className="hint"
        onToggle={(event) => {
          if (event.currentTarget.open) onHint()
        }}
      >
        <summary>Pista</summary>
        <p>{challenge.hint}</p>
        {challenge.hintDiagram && <pre className="hint-diagram">{challenge.hintDiagram}</pre>}
        {challenge.hintDetail && <p className="hint-detail">{challenge.hintDetail}</p>}
      </details>

      <button type="button" className="btn btn-ghost restart" onClick={onRestart}>
        Reiniciar reto
      </button>
        </>
      )}
    </section>
  )
}

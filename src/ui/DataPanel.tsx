import { useEffect, useMemo, useState } from 'react'
import {
  formatSeconds,
  serializeStudy,
  type StudyRecord,
  type StudySummary,
  type Survey,
} from '../game/study'

interface Props {
  open: boolean
  study: StudyRecord
  summary: StudySummary
  titles: Record<string, string>
  onClose: () => void
  onSurvey: (survey: Omit<Survey, 'at'>) => void
  onReset: () => void
}

export default function DataPanel({
  open,
  study,
  summary,
  titles,
  onClose,
  onSurvey,
  onReset,
}: Props) {
  const [clarity, setClarity] = useState(4)
  const [fun, setFun] = useState(4)
  const [comment, setComment] = useState('')
  const [copied, setCopied] = useState<'idle' | 'ok' | 'error'>('idle')

  const json = useMemo(() => serializeStudy(study), [study])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const download = () => {
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `corriente-playtest-${study.id.slice(0, 8)}.json`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json)
      setCopied('ok')
    } catch {
      setCopied('error')
    }
    window.setTimeout(() => setCopied('idle'), 1800)
  }

  const reset = () => {
    if (window.confirm('¿Borrar los datos y el progreso de esta sesión? No se puede deshacer.')) {
      onReset()
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="panel data-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="data-head">
          <div>
            <h2 id="data-title">Datos del playtest</h2>
            <p className="muted small">
              Sesión <b>{study.id.slice(0, 8)}</b> · solo en este navegador · nada se envía a
              internet.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Cerrar">
            Cerrar
          </button>
        </div>

        <div className="data-metrics">
          <Metric label="Primer «aha»" value={formatSeconds(summary.firstLampSeconds)} hint="primer brillo" />
          <Metric label="Reto 1" value={formatSeconds(summary.firstChallengeSeconds)} hint="victoria" />
          <Metric
            label="Retos"
            value={`${summary.completedChallenges}/${summary.perChallenge.length}`}
            hint="completados"
          />
          <Metric label="Taller" value={formatSeconds(summary.firstWorkshopSeconds)} hint="primera entrada" />
          <Metric
            label="Producción"
            value={formatSeconds(summary.firstProductionSeconds)}
            hint="primera chispa"
          />
          <Metric
            label="1.ª mejora"
            value={formatSeconds(summary.firstUpgradeSeconds)}
            hint="compra"
          />
          <Metric
            label="1.ª patente"
            value={formatSeconds(summary.firstPatentSeconds)}
            hint="prestigio"
          />
          <Metric label="Mejoras" value={String(summary.upgrades)} hint="compradas" />
          <Metric label="Patentes" value={String(summary.patents)} hint="registradas" />
          <Metric label="Tiempo total" value={formatSeconds(summary.totalSeconds)} hint="en sesión" />
          <Metric label="Fundidas" value={String(summary.burns)} hint="lámparas" />
          <Metric label="Pistas" value={String(summary.hints)} hint="abiertas" />
          <Metric label="Reinicios" value={String(summary.restarts)} hint="de reto" />
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Reto</th>
                <th>Intentos</th>
                <th>Mejor</th>
                <th>Mediana</th>
                <th>Fundidas</th>
                <th>Pistas</th>
              </tr>
            </thead>
            <tbody>
              {summary.perChallenge.map((row) => (
                <tr key={row.id}>
                  <td>{titles[row.id] ?? row.id}</td>
                  <td>{row.attempts}</td>
                  <td>{formatSeconds(row.bestSeconds)}</td>
                  <td>{formatSeconds(row.medianSeconds)}</td>
                  <td>{row.burns}</td>
                  <td>{row.hints}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="survey">
          <div className="panel-title">Tu opinión</div>
          {summary.survey ? (
            <div className="survey-done">
              <p>
                Claridad <b>{summary.survey.clarity}/5</b> · Ganas de seguir{' '}
                <b>{summary.survey.fun}/5</b>
              </p>
              {summary.survey.comment && <p className="survey-comment">“{summary.survey.comment}”</p>}
              <p className="muted small">Respuesta guardada. Gracias.</p>
            </div>
          ) : (
            <form
              className="survey-form"
              onSubmit={(event) => {
                event.preventDefault()
                onSurvey({ clarity, fun, comment })
              }}
            >
              <label>
                <span>¿Se entendió el objetivo?</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={clarity}
                  onChange={(event) => setClarity(Number(event.target.value))}
                />
                <b>{clarity}/5</b>
              </label>
              <label>
                <span>¿Te dieron ganas de seguir a la era 1?</span>
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={fun}
                  onChange={(event) => setFun(Number(event.target.value))}
                />
                <b>{fun}/5</b>
              </label>
              <label className="survey-comment-field">
                <span>¿Algo que confundiera o faltara?</span>
                <textarea
                  value={comment}
                  maxLength={600}
                  rows={2}
                  placeholder="Opcional"
                  onChange={(event) => setComment(event.target.value)}
                />
              </label>
              <button type="submit" className="btn btn-primary">
                Guardar respuesta
              </button>
            </form>
          )}
        </section>

        <details className="json-preview">
          <summary>Ver JSON</summary>
          <pre>{json.slice(0, 6000)}{json.length > 6000 ? '\n…' : ''}</pre>
        </details>

        <footer className="data-actions">
          <button type="button" className="btn btn-primary" onClick={download}>
            Descargar JSON
          </button>
          <button type="button" className="btn btn-ghost" onClick={copy}>
            {copied === 'ok' ? 'Copiado' : copied === 'error' ? 'No se pudo' : 'Copiar'}
          </button>
          <span className="data-actions-spacer" />
          <button type="button" className="btn btn-ghost danger" onClick={reset}>
            Borrar datos
          </button>
        </footer>
      </section>
    </div>
  )
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="data-metric">
      <span className="data-metric-label">{label}</span>
      <span className="data-metric-value">{value}</span>
      <span className="data-metric-hint">{hint}</span>
    </div>
  )
}

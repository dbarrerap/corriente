import { useEffect, useRef } from 'react'
import type { Challenge } from '../game/challenges'

interface Props {
  open: boolean
  challenge: Challenge
  index: number
  total: number
  stats: { seconds: number; burns: number } | null
  reward: number | null
  workshopUnlocked: boolean
  onNext: () => void
  onWorkshop: () => void
  onData: () => void
  onClose: () => void
}

export default function SuccessModal({
  open,
  challenge,
  index,
  total,
  stats,
  reward,
  workshopUnlocked,
  onNext,
  onWorkshop,
  onData,
  onClose,
}: Props) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!open) return null
  const last = index + 1 >= total

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="panel success-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="success-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="success-mark" aria-hidden="true">
          ✓
        </div>
        <p className="success-kicker">
          Reto {String(index + 1).padStart(2, '0')} completado
        </p>
        <h2 id="success-title">{challenge.title}</h2>
        <p className="success-lede">
          {challenge.successNote ?? 'El circuito se comporta como debe.'}
        </p>

        <dl className="success-stats">
          <div>
            <dt>Tiempo</dt>
            <dd>{stats ? `${stats.seconds.toFixed(1)} s` : '—'}</dd>
          </div>
          <div>
            <dt>Fundidas</dt>
            <dd>{stats ? stats.burns : 0}</dd>
          </div>
          {reward != null && reward > 0 && (
            <div>
              <dt>Recompensa</dt>
              <dd>+{reward} ✦</dd>
            </div>
          )}
        </dl>

        <div className="success-actions">
          {last ? (
            <button type="button" className="btn btn-primary" autoFocus onClick={onData}>
              Terminar y enviar datos →
            </button>
          ) : (
            <button type="button" className="btn btn-primary" autoFocus onClick={onNext}>
              Siguiente reto →
            </button>
          )}
          {workshopUnlocked && (
            <button type="button" className="btn btn-ghost" onClick={onWorkshop}>
              Ir al taller ✦
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Seguir en este reto
          </button>
        </div>
      </section>
    </div>
  )
}

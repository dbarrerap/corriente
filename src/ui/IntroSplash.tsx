import { useEffect, useRef } from 'react'

interface Props {
  open: boolean
  firstTime: boolean
  onStart: () => void
  onTour: () => void
}

/**
 * Presentación inicial. No es solo un splash decorativo: explica el objetivo
 * de la era 0 y las tres acciones básicas antes de que el jugador toque nada.
 */
export default function IntroSplash({ open, firstTime, onStart, onTour }: Props) {
  const startRef = useRef(onStart)
  startRef.current = onStart
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') startRef.current()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    const focus = requestAnimationFrame(() => {
      buttonRef.current?.focus({ preventScroll: true })
    })
    return () => {
      cancelAnimationFrame(focus)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!open) return null

  return (
    <main className="intro-screen" role="dialog" aria-modal="true" aria-labelledby="intro-title">
      <section className="intro-card">
        <div className="intro-top">
          <div className="brand intro-brand">
            CORRIENTE<span className="brand-dot">_</span>
          </div>
          <span className="era-chip">Era 0 · Electricidad</span>
        </div>

        <h1 id="intro-title">
          De un electrón
          <br />a una instrucción.
        </h1>
        <p className="intro-lede">
          CORRIENTE es un juego de ingeniería incremental. Empiezas con una pila y una lámpara;
          la meta final es construir una CPU capaz de ejecutar tu propio ensamblador.
        </p>

        <div className="intro-goal">
          <span className="intro-label">Tu objetivo en la era 0</span>
          <p>
            Completa los ocho retos, entiende qué hace cada circuito y haz crecer el taller.
            El último reto abre el camino al transistor.
          </p>
        </div>

        <div className="intro-steps">
          <div className="intro-step">
            <b>01</b>
            <span>Elige una pieza y toca una celda del tablero.</span>
          </div>
          <div className="intro-step">
            <b>02</b>
            <span>Sigue el objetivo del reto; la pista explica el concepto.</span>
          </div>
          <div className="intro-step">
            <b>03</b>
            <span>Repara lámparas fundidas y vuelve al taller para producir chispas.</span>
          </div>
        </div>

        <p className="intro-note">
          No hay una única solución: cada reto valida cómo se comporta el circuito. Al completar
          uno, el taller y el siguiente reto quedan desbloqueados.
        </p>

        <div className="intro-actions">
          <div className="intro-buttons">
            <button
              ref={buttonRef}
              type="button"
              className="btn btn-primary intro-start"
              onClick={onStart}
            >
              {firstTime ? 'Empezar la era 0 →' : 'Volver al juego'}
            </button>
            <button type="button" className="btn btn-ghost intro-tour" onClick={onTour}>
              {firstTime ? 'Ver tour' : 'Repetir tour'}
            </button>
          </div>
          <p className="intro-foot">
            El tour recorre retos, piezas, tablero e inspector. También puedes reabrirlo con el
            botón <b>?</b>.
          </p>
        </div>
      </section>
    </main>
  )
}

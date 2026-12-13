import { useEffect, useRef } from 'react'

const AUTO_CLOSE_MS = 5000

interface Props {
  open: boolean
  onClose: () => void
}

/**
 * Aviso de fuente única. Se cierra solo a los 5 segundos o con el botón.
 * No deshabilita la herramienta Pila: la pila existente se puede seguir
 * seleccionando y rotando.
 */
export default function BatteryLimitModal({ open, onClose }: Props) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => closeRef.current(), AUTO_CLOSE_MS)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="modal-backdrop battery-limit-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <section
        className="panel battery-limit-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="battery-limit-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="battery-limit-icon" aria-hidden="true">
          ⚡
        </div>
        <p className="battery-limit-kicker">Fuente única</p>
        <h2 id="battery-limit-title">Solo se permite una batería</h2>
        <p className="battery-limit-text">
          El tablero ya tiene una pila. Puedes seleccionarla y rotarla con la herramienta
          Pila; para colocar otra, bórrala primero.
        </p>
        <div className="battery-limit-timer" aria-hidden="true">
          <span />
        </div>
        <button type="button" className="btn btn-primary battery-limit-close" autoFocus onClick={onClose}>
          Entendido
        </button>
      </section>
    </div>
  )
}

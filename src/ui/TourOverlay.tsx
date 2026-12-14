import { useEffect, useRef, useState } from 'react'

export interface TourStep {
  id: string
  target: string
  title: string
  body: string
  tab?: 'challenge' | 'workshop' | 'pieces' | 'inspector' | 'more'
}

interface Props {
  open: boolean
  steps: TourStep[]
  index: number
  onPrev: () => void
  onNext: () => void
  onFinish: () => void
  onSkip: () => void
}

interface Rect {
  top: number
  left: number
  width: number
  height: number
}

const CARD_WIDTH = 320
const CARD_HEIGHT = 200
const MARGIN = 12

export default function TourOverlay({
  open,
  steps,
  index,
  onPrev,
  onNext,
  onFinish,
  onSkip,
}: Props) {
  const [rect, setRect] = useState<Rect | null>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const skipRef = useRef(onSkip)
  skipRef.current = onSkip
  const step = steps[index]
  const last = index === steps.length - 1

  useEffect(() => {
    if (!open || !step) return

    const updateViewport = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight })
    }
    updateViewport()

    let raf = 0
    let scrolledTarget: Element | null = null
    const measure = () => {
      const element = document.querySelector(step.target)
      if (!element) {
        setRect(null)
      } else {
        if (element !== scrolledTarget) {
          scrolledTarget = element
          element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }
        const box = element.getBoundingClientRect()
        const next = {
          top: Math.round(box.top),
          left: Math.round(box.left),
          width: Math.round(box.width),
          height: Math.round(box.height),
        }
        setRect((previous) =>
          previous &&
          previous.top === next.top &&
          previous.left === next.left &&
          previous.width === next.width &&
          previous.height === next.height
            ? previous
            : next,
        )
      }
      raf = requestAnimationFrame(measure)
    }
    measure()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') skipRef.current()
    }
    window.addEventListener('resize', updateViewport)
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', updateViewport)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, step])

  if (!open || !step) return null

  const width = Math.min(CARD_WIDTH, Math.max(240, (viewport.width || 360) - 24))
  let top = viewport.height / 2 - CARD_HEIGHT / 2
  let left = viewport.width / 2 - width / 2
  let below = true

  if (rect) {
    below = rect.top + rect.height / 2 < viewport.height / 2
    top = below ? rect.top + rect.height + 12 : rect.top - CARD_HEIGHT - 12
    left = rect.left + rect.width / 2 - width / 2
  }

  top = Math.max(MARGIN, Math.min(typeof window !== 'undefined' ? window.innerHeight - CARD_HEIGHT - MARGIN : top, top))
  left = Math.max(MARGIN, Math.min((viewport.width || 360) - width - MARGIN, left))

  return (
    <div className="tour-layer" aria-live="polite">
      {rect ? (
        <div
          className="tour-spotlight"
          style={{
            top: rect.top - 4,
            left: rect.left - 4,
            width: rect.width + 8,
            height: rect.height + 8,
          }}
        />
      ) : (
        <div className="tour-dim" />
      )}

      <section
        className={`tour-card ${rect ? '' : 'is-centered'}`}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        style={rect ? { top, left, width } : { top, left, width }}
      >
        <div className="tour-head">
          <span className="tour-kicker">Guía · interfaz</span>
          <button type="button" className="tour-skip" onClick={onSkip}>
            Saltar tour
          </button>
        </div>
        <h3 id="tour-title">{step.title}</h3>
        <p>{step.body}</p>
        <div className="tour-foot">
          <span className="tour-progress">
            {index + 1} / {steps.length}
          </span>
          <div className="tour-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onPrev}
              disabled={index === 0}
            >
              Anterior
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={last ? onFinish : onNext}
            >
              {last ? 'Terminar' : 'Siguiente →'}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

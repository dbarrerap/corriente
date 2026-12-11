import { PATENT_BONUS } from '../game/workshop'

interface Props {
  open: boolean
  patents: number
  onClose: () => void
}

export default function PrestigeModal({ open, patents, onClose }: Props) {
  if (!open) return null
  const bonus = Math.round((1 + PATENT_BONUS * patents) * 100) - 100

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="panel prestige-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prestige-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="prestige-mark">✦</div>
        <h2 id="prestige-title">Patente registrada</h2>
        <p className="prestige-lede">
          Tu máquina ya está en el expediente. La próxima run empieza con los mismos planos y más
          corriente en las venas.
        </p>
        <dl className="prestige-stats">
          <div>
            <dt>Patentes</dt>
            <dd>{patents}</dd>
          </div>
          <div>
            <dt>Bonus permanente</dt>
            <dd>+{bonus} %</dd>
          </div>
          <div>
            <dt>Tablero</dt>
            <dd>conservado</dd>
          </div>
        </dl>
        <div className="prestige-era">
          <span className="era-chip">Era 1 · Transistor</span>
          <p>
            El expediente queda abierto. Cuando el taller vuelva a producir, la siguiente era
            empezará por una pieza que no es un cable: el transistor.
          </p>
        </div>
        <button type="button" className="btn btn-primary prestige-close" onClick={onClose}>
          Seguir en el taller
        </button>
      </section>
    </div>
  )
}

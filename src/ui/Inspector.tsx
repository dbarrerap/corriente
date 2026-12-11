import { RESISTOR_PRESETS } from '../sim/engine'
import type { Cell, Readout } from '../sim/types'

const NAMES: Record<Cell['kind'], string> = {
  wire: 'Cable',
  battery: 'Pila',
  lamp: 'Lámpara',
  resistor: 'Resistencia',
  switch: 'Interruptor',
}

interface Props {
  cell: Cell | null
  readout: Readout | null
  brightness: number
  onValue: (value: number) => void
  onToggle: () => void
  onRotate: () => void
  onDelete: () => void
}

export default function Inspector({
  cell,
  readout,
  brightness,
  onValue,
  onToggle,
  onRotate,
  onDelete,
}: Props) {
  if (!cell) {
    return (
      <section className="panel inspector">
        <div className="panel-title">Inspector</div>
        <p className="muted">
          Selecciona un componente para ver su tensión, corriente y potencia en tiempo real.
        </p>
        <ul className="legend">
          <li>
            <b>V</b> tensión en el nodo
          </li>
          <li>
            <b>A</b> corriente que lo atraviesa
          </li>
          <li>
            <b>W</b> potencia disipada
          </li>
        </ul>
        <p className="muted small">Pasa el cursor por el tablero para leer la tensión de cada nodo.</p>
      </section>
    )
  }

  return (
    <section className="panel inspector">
      <div className="panel-title">
        {NAMES[cell.kind]}
        {cell.kind !== 'wire' && <span className="chip">{cell.rot === 0 ? 'horizontal' : 'vertical'}</span>}
      </div>

      {readout && cell.kind !== 'wire' && (
        <div className="readout-grid">
          <div>
            <span className="readout-label">Tensión</span>
            <span className="readout-value">{Math.abs(readout.voltage).toFixed(2)} V</span>
          </div>
          <div>
            <span className="readout-label">Corriente</span>
            <span className="readout-value">{Math.abs(readout.current).toFixed(3)} A</span>
          </div>
          <div>
            <span className="readout-label">Potencia</span>
            <span className="readout-value">{readout.power.toFixed(3)} W</span>
          </div>
        </div>
      )}

      {cell.kind === 'wire' && readout && (
        <div className="readout-grid single">
          <div>
            <span className="readout-label">Tensión del nodo</span>
            <span className="readout-value">{Math.abs(readout.nodeVoltage).toFixed(2)} V</span>
          </div>
        </div>
      )}

      {cell.kind === 'resistor' && (
        <div className="field">
          <span className="readout-label">Valor</span>
          <div className="presets">
            {RESISTOR_PRESETS.map((value) => (
              <button
                key={value}
                type="button"
                className={`preset ${(cell.value ?? 100) === value ? 'is-active' : ''}`}
                onClick={() => onValue(value)}
              >
                {value}Ω
              </button>
            ))}
          </div>
          <span className="muted small">Potencia nominal: 0,25 W</span>
        </div>
      )}

      {cell.kind === 'lamp' && (
        <div className="field">
          <span className="readout-label">Brillo</span>
          <div className="bar">
            <div className="bar-fill lamp-fill" style={{ width: `${Math.min(100, brightness * 100)}%` }} />
          </div>
          <span className={`small ${cell.burned ? 'danger' : 'muted'}`}>
            {cell.burned
              ? 'Fundida. Pulsa Reparar para revivirla.'
              : `${Math.round(brightness * 100)} % de su brillo nominal`}
          </span>
        </div>
      )}

      {cell.kind === 'switch' && (
        <div className="field">
          <span className="readout-label">Estado</span>
          <button type="button" className={`btn ${cell.closed ? 'btn-amber' : ''}`} onClick={onToggle}>
            {cell.closed ? 'Cerrado · conduce' : 'Abierto · corta'}
          </button>
        </div>
      )}

      {cell.kind === 'battery' && (
        <p className="muted small">Fuerza electromotriz 9 V con 0,3 Ω internos. Se calienta si la cortocircuitas.</p>
      )}

      <div className="inspector-actions">
        {cell.kind !== 'wire' && (
          <button type="button" className="btn btn-ghost" onClick={onRotate}>
            Rotar <kbd>R</kbd>
          </button>
        )}
        <button type="button" className="btn btn-ghost danger" onClick={onDelete}>
          Quitar <kbd>⌫</kbd>
        </button>
      </div>
    </section>
  )
}

import type { Cell, Readout } from '../sim/types'

const NAMES: Record<Cell['kind'], string> = {
  wire: 'Cable',
  battery: 'Pila',
  lamp: 'Lámpara',
  resistor: 'Resistencia',
  switch: 'Interruptor',
  transistor: 'Transistor',
}

interface Props {
  cell: Cell | null
  readout: Readout | null
  brightness: number
}

export default function Inspector({ cell, readout, brightness }: Props) {
  if (!cell) {
    return (
      <section className="panel inspector">
        <div className="panel-title">Inspector</div>
        <p className="muted small">Selecciona un componente del tablero para ver sus lecturas.</p>
      </section>
    )
  }

  return (
    <section className="panel inspector">
      <div className="panel-title">
        {NAMES[cell.kind]}
        {cell.kind !== 'wire' && (
          <span className="chip">{cell.rot === 0 ? 'horizontal' : 'vertical'}</span>
        )}
      </div>

      {readout && cell.kind !== 'wire' && cell.kind !== 'transistor' && (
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

      {cell.kind === 'transistor' && (
        <div className="readout-grid">
          <div>
            <span className="readout-label">Tensión B-E</span>
            <span className="readout-value">{(readout?.vbe ?? 0).toFixed(2)} V</span>
          </div>
          <div>
            <span className="readout-label">Tensión C-E</span>
            <span className="readout-value">{Math.abs(readout?.voltage ?? 0).toFixed(2)} V</span>
          </div>
          <div>
            <span className="readout-label">Estado</span>
            <span className="readout-value">{readout?.on ? 'Conduce' : 'Corte'}</span>
          </div>
        </div>
      )}

      {cell.kind === 'resistor' && (
        <div className="readout-grid single">
          <div>
            <span className="readout-label">Resistencia</span>
            <span className="readout-value">{cell.value ?? 100} Ω</span>
          </div>
        </div>
      )}

      {cell.kind === 'lamp' && (
        <div className="field">
          <span className="readout-label">Brillo</span>
          <div className="bar">
            <div
              className="bar-fill lamp-fill"
              style={{ width: `${Math.min(100, brightness * 100)}%` }}
            />
          </div>
          <span className={`small ${cell.burned ? 'danger' : 'muted'}`}>
            {cell.burned ? 'Fundida.' : `${Math.round(brightness * 100)} % de su brillo nominal`}
          </span>
        </div>
      )}

      {cell.kind === 'switch' && (
        <div className="field">
          <span className="readout-label">Estado</span>
          <span className="readout-value">{cell.closed ? 'Cerrado · conduce' : 'Abierto · corta'}</span>
        </div>
      )}

      {cell.kind === 'resistor' && (
        <p className="muted small">
          Para cambiarla, bórrala y coloca una nueva desde Piezas.
        </p>
      )}

      {cell.kind === 'battery' && (
        <p className="muted small">Se calienta si la cortocircuitas.</p>
      )}

      {cell.kind === 'transistor' && (
        <p className="muted small">La base detecta tensión; no consume corriente.</p>
      )}
    </section>
  )
}

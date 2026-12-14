import { PATENT_THRESHOLD } from '../game/workshop'

interface Props {
  patents: number
  patentProgress: number
  onClose?: () => void
}

interface NodeProps {
  title: string
  subtitle: string
  state: 'done' | 'available' | 'locked'
}

function TreeNode({ title, subtitle, state }: NodeProps) {
  return (
    <div className={`tree-node is-${state}`}>
      <span className="tree-node-dot" aria-hidden="true" />
      <div>
        <b>{title}</b>
        <small>{subtitle}</small>
      </div>
      <span className="tree-node-state">
        {state === 'done' ? 'Hecho' : state === 'available' ? 'Disponible' : 'Bloqueado'}
      </span>
    </div>
  )
}

/**
 * Primer boceto del árbol de desarrollo. Todavía no compra nodos: muestra el
 * estado de la Era 0 y el hito Transistor que abre la Era 1.
 */
export default function DevelopmentPanel({ patents, patentProgress, onClose }: Props) {
  const transistorOpen = patents > 0
  const progress = Math.round(Math.min(1, Math.max(0, patentProgress)) * 100)
  const remaining = Math.max(0, Math.ceil(PATENT_THRESHOLD * (1 - patentProgress)))

  return (
    <section className="panel development" data-tour="tree">
      <div className="panel-title">
        Árbol de desarrollo
        {onClose && (
          <button type="button" className="development-close" aria-label="Cerrar árbol" onClick={onClose}>
            ×
          </button>
        )}
      </div>

      <p className="muted small">
        La primera patente abre el nodo Transistor. Los siguientes hitos se desbloquearán desde
        aquí.
      </p>

      <div className="development-track">
        <TreeNode
          title="Electricidad"
          subtitle="Era 0 · circuitos y señales"
          state="done"
        />
        <div className="tree-link" aria-hidden="true" />
        <TreeNode
          title="Transistor"
          subtitle={transistorOpen ? 'Era 1 disponible' : 'Requiere la primera patente'}
          state={transistorOpen ? 'available' : 'locked'}
        />
        <div className="tree-link" aria-hidden="true" />
        <TreeNode
          title="Compuertas lógicas"
          subtitle="Se desbloquea al cerrar la Era 1"
          state="locked"
        />
        <div className="tree-link" aria-hidden="true" />
        <TreeNode title="CPU" subtitle="El horizonte de la era" state="locked" />
      </div>

      <div className="development-patent">
        <div>
          <span className="readout-label">Patentes</span>
          <b>{patents}</b>
        </div>
        <div>
          <span className="readout-label">Siguiente patente</span>
          <b>{remaining > 0 ? `${remaining} ✦` : 'lista'}</b>
        </div>
      </div>
      <div className="bar">
        <div className="bar-fill" style={{ width: `${progress}%` }} />
      </div>
    </section>
  )
}

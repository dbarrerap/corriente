import type { ReactNode } from 'react'
import { PATENT_THRESHOLD } from '../game/workshop'
import type { EraId } from '../game/progress'

interface Props {
  patents: number
  patentProgress: number
  points: number
  unlockedNodes: string[]
  era: EraId
  onUnlockTransistor: () => void
  onEnterEra1: () => void
  onEnterEra0: () => void
  onClose?: () => void
}

interface NodeProps {
  title: string
  subtitle: string
  state: 'done' | 'available' | 'locked'
  action?: ReactNode
}

function TreeNode({ title, subtitle, state, action }: NodeProps) {
  return (
    <div className={`tree-node is-${state}`}>
      <span className="tree-node-dot" aria-hidden="true" />
      <div className="tree-node-copy">
        <b>{title}</b>
        <small>{subtitle}</small>
      </div>
      <span className="tree-node-state">
        {state === 'done' ? 'Hecho' : state === 'available' ? 'Disponible' : 'Bloqueado'}
      </span>
      {action && <div className="tree-node-action">{action}</div>}
    </div>
  )
}

/**
 * Ruta de desarrollo funcional: la primera patente otorga un punto que se
 * invierte en el nodo Transistor. Al desbloquearlo se habilita la Era 1.
 */
export default function DevelopmentPanel({
  patents,
  patentProgress,
  points,
  unlockedNodes,
  era,
  onUnlockTransistor,
  onEnterEra1,
  onEnterEra0,
  onClose,
}: Props) {
  const transistorUnlocked = unlockedNodes.includes('transistor')
  const canUnlock = !transistorUnlocked && points >= 1
  const progress = Math.round(Math.min(1, Math.max(0, patentProgress)) * 100)
  const remaining = Math.max(0, Math.ceil(PATENT_THRESHOLD * (1 - patentProgress)))

  return (
    <section className="panel development" data-tour="tree">
      <div className="panel-title">
        Ruta de desarrollo
        {onClose && (
          <button type="button" className="development-close" aria-label="Cerrar ruta" onClick={onClose}>
            ×
          </button>
        )}
      </div>

      <p className="muted small">
        Cada patente otorga un punto de desarrollo. Invierte el primero en el nodo Transistor
        para abrir la Era 1; los siguientes hitos se desbloquearán desde aquí.
      </p>

      <div className="development-track">
        <TreeNode
          title="Electricidad"
          subtitle="Era 0 · circuitos y señales"
          state="done"
          action={
            era === 1 ? (
              <button type="button" className="tree-action" onClick={onEnterEra0}>
                Volver a Era 0
              </button>
            ) : null
          }
        />
        <div className="tree-link" aria-hidden="true" />
        <TreeNode
          title="Transistor"
          subtitle={
            transistorUnlocked
              ? era === 1
                ? 'Era 1 activa'
                : 'Era 1 desbloqueada'
              : canUnlock
                ? 'Listo para desbloquear'
                : 'Requiere 1 punto de patente'
          }
          state={transistorUnlocked ? 'done' : canUnlock ? 'available' : 'locked'}
          action={
            transistorUnlocked ? (
              era === 1 ? (
                <span className="tree-node-active">Era 1 activa</span>
              ) : (
                <button type="button" className="tree-action" onClick={onEnterEra1}>
                  Entrar a Era 1
                </button>
              )
            ) : canUnlock ? (
              <button type="button" className="tree-action" onClick={onUnlockTransistor}>
                Desbloquear · 1 punto
              </button>
            ) : null
          }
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
          <span className="readout-label">Puntos disponibles</span>
          <b>{points}</b>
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

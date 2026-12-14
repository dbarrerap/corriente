import { useEffect, useState } from 'react'
import {
  PATENT_BONUS,
  PATENT_THRESHOLD,
  UPGRADES,
  canBuyUpgrade,
  nextUpgradeCost,
  patentAvailable,
  patentProgress,
  upgradeLevel,
  type UpgradeId,
  type WorkshopState,
} from '../game/workshop'

interface Props {
  workshop: WorkshopState
  rate: number
  collapsible?: boolean
  collapsed?: boolean
  onToggle?: () => void
  onBuy: (id: UpgradeId) => void
  onPrestige: () => void
  onChallenges: () => void
}

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V']

function fmt(value: number, digits = 1): string {
  return value.toLocaleString('es-ES', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export default function WorkshopPanel({
  workshop,
  rate,
  collapsible,
  collapsed,
  onToggle,
  onBuy,
  onPrestige,
  onChallenges,
}: Props) {
  const [idle, setIdle] = useState(false)
  const producing = rate > 0.01

  // Si no hay producción en 30 s, el panel propone el circuito mínimo.
  useEffect(() => {
    if (producing) {
      setIdle(false)
      return
    }
    const timer = window.setTimeout(() => setIdle(true), 30_000)
    return () => window.clearTimeout(timer)
  }, [producing])

  const progress = patentProgress(workshop)
  const earned = Math.round(Math.min(workshop.runEarned, PATENT_THRESHOLD))
  const ready = patentAvailable(workshop)

  return (
    <section className={`panel workshop ${collapsed ? 'is-collapsed' : ''}`} data-tour="mode-panel">
      <div className="challenge-head">
        {collapsible ? (
          <button
            type="button"
            className="panel-title-toggle workshop-title-toggle"
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expandir taller' : 'Colapsar taller'}
            onClick={onToggle}
          >
            <span className="challenge-index">Taller</span>
            <span className="chip">{workshop.patents} patente{workshop.patents === 1 ? '' : 's'}</span>
          </button>
        ) : (
          <>
            <span className="challenge-index">Taller</span>
            <span className="chip">{workshop.patents} patente{workshop.patents === 1 ? '' : 's'}</span>
          </>
        )}
      </div>

      {!collapsed && (
        <>
      <div className="production">
        <div className="production-rate">
          <span className="production-value">{producing ? `+${fmt(rate)}` : '0,0'}</span>
          <span className="production-unit">✦/s</span>
        </div>
        <div className="production-stock">
          <b>{fmt(workshop.chispas, 0)}</b> ✦ disponibles
        </div>
      </div>

      <p className="workshop-note">
        Cada lámpara a su tensión nominal produce 1 ✦/s. Sobrecargarla no da más luz: solo la
        funde. La producción se pausa mientras estás en un reto.
      </p>

      {idle && !producing && (
        <div className="workshop-help">
          <strong>El taller está en silencio.</strong>
          <span>
            Prueba el circuito mínimo: pila → resistencia → lámpara → cable. La resistencia deja a
            la lámpara en sus 3 V y el resto se queda en el camino.
          </span>
        </div>
      )}

      <div className="panel-title workshop-title">Mejoras</div>
      <div className="upgrades">
        {UPGRADES.map((def) => {
          const level = upgradeLevel(workshop, def.id)
          const cost = nextUpgradeCost(workshop, def.id)
          const maxed = cost == null
          const affordable = canBuyUpgrade(workshop, def.id)
          return (
            <div key={def.id} className={`upgrade ${maxed ? 'is-max' : ''}`}>
              <div className="upgrade-head">
                <span className="upgrade-name">{def.name}</span>
                <span className="upgrade-level">
                  {level > 0 ? ROMAN[level] : '—'}/{ROMAN[def.maxLevel]}
                </span>
              </div>
              <p className="upgrade-blurb">{def.blurb}</p>
              {maxed ? (
                <span className="upgrade-max">Máximo alcanzado</span>
              ) : (
                <button
                  type="button"
                  className={`btn ${affordable ? 'btn-primary' : 'btn-ghost'} upgrade-buy`}
                  disabled={!affordable}
                  onClick={() => onBuy(def.id)}
                >
                  {def.name} {ROMAN[level + 1]} · {fmt(cost ?? 0, 0)} ✦
                </button>
              )}
            </div>
          )
        })}
      </div>

      <div className="patent">
        <div className="panel-title workshop-title">
          Patente
          <span className="chip">+{Math.round(PATENT_BONUS * 100)} % permanente</span>
        </div>
        <div className="bar patent-bar">
          <div className="bar-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
        <div className="patent-status">
          <span>
            {earned}/{PATENT_THRESHOLD} ✦ producidas en esta run
          </span>
          <span className="muted small">{workshop.patents} ya registradas</span>
        </div>
        <button
          type="button"
          className={`btn ${ready ? 'btn-amber' : 'btn-ghost'} patent-btn`}
          disabled={!ready}
          onClick={onPrestige}
        >
          {ready ? 'Patentar y reiniciar la run' : `Faltan ${PATENT_THRESHOLD - earned} ✦`}
        </button>
        <p className="muted small patent-note">
          Patentar reinicia chispas y mejoras, conserva el tablero y suma un +20 % permanente.
        </p>
      </div>

      <button type="button" className="btn btn-ghost workshop-back" onClick={onChallenges}>
        ← Volver a los retos
      </button>
        </>
      )}
    </section>
  )
}

import { useEffect, useRef, type ReactNode } from 'react'

export type MobileTab = 'challenge' | 'workshop' | 'pieces' | 'tree' | 'more'

interface TabDef {
  id: MobileTab
  label: string
  glyph: string
  needsWorkshop?: boolean
}

const TABS: TabDef[] = [
  { id: 'challenge', label: 'Reto', glyph: '◎' },
  { id: 'pieces', label: 'Piezas', glyph: '▦' },
  { id: 'tree', label: 'Árbol', glyph: '⌁' },
  { id: 'workshop', label: 'Taller', glyph: '✦', needsWorkshop: true },
  { id: 'more', label: 'Más', glyph: '⋯' },
]

interface Props {
  activeTab: MobileTab
  expanded: boolean
  title: string
  status: string
  tone: string
  titleIsChallenge?: boolean
  chispas: number
  rateLabel: string
  workshopUnlocked: boolean
  onTab: (tab: MobileTab) => void
  onToggleExpanded: () => void
  children: ReactNode
}

export default function MobileDock({
  activeTab,
  expanded,
  title,
  status,
  tone,
  titleIsChallenge,
  chispas,
  rateLabel,
  workshopUnlocked,
  onTab,
  onToggleExpanded,
  children,
}: Props) {
  const bodyRef = useRef<HTMLDivElement | null>(null)

  // Cada pestaña arranca arriba; el scroll de la anterior no se hereda.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }, [activeTab])

  return (
    <section className={`mobile-dock ${expanded ? 'is-expanded' : ''}`} aria-label="Panel de juego">
      <button
        type="button"
        className="mobile-dock-head"
        aria-expanded={expanded}
        aria-controls="mobile-dock-body"
        aria-label={`${title}. ${status}. ${expanded ? 'Colapsar panel' : 'Expandir panel'}`}
        onClick={onToggleExpanded}
      >
        <span className="mobile-dock-heading">
          <span className={`mobile-dock-title ${titleIsChallenge ? 'is-challenge' : ''}`}>
            {title}
          </span>
          <span className={`mobile-dock-status tone-${tone}`}>{status}</span>
        </span>
        <span className="mobile-dock-actions">
          {workshopUnlocked && (
            <span className="mobile-dock-chispas">
              <b>✦ {chispas.toLocaleString('es-ES')}</b>
              {rateLabel !== '0,0' ? <small>+{rateLabel}/s</small> : null}
            </span>
          )}
          <span className="mobile-dock-chevron" aria-hidden="true">
            {expanded ? '▾' : '▴'}
          </span>
        </span>
      </button>

      <div className="mobile-dock-body" id="mobile-dock-body" ref={bodyRef}>
        {children}
      </div>

      <nav className="mobile-nav" aria-label="Secciones del juego">
        {TABS.map((tab) => {
          const disabled = Boolean(tab.needsWorkshop && !workshopUnlocked)
          return (
            <button
              key={tab.id}
              type="button"
              className={`mobile-nav-item ${activeTab === tab.id ? 'is-active' : ''}`}
              data-tour={`tab-${tab.id}`}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              disabled={disabled}
              onClick={() => onTab(tab.id)}
            >
              <span className="mobile-nav-icon" aria-hidden="true">
                {tab.glyph}
              </span>
              <span>{tab.label}</span>
            </button>
          )
        })}
      </nav>
    </section>
  )
}

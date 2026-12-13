import type { ReactNode } from 'react'

export type MobileTab = 'challenge' | 'workshop' | 'pieces' | 'inspector' | 'more'

interface TabDef {
  id: MobileTab
  label: string
  glyph: string
  needsWorkshop?: boolean
}

const TABS: TabDef[] = [
  { id: 'challenge', label: 'Reto', glyph: '◎' },
  { id: 'workshop', label: 'Taller', glyph: '✦', needsWorkshop: true },
  { id: 'pieces', label: 'Piezas', glyph: '▦' },
  { id: 'inspector', label: 'Inspector', glyph: '⌕' },
  { id: 'more', label: 'Más', glyph: '⋯' },
]

interface Props {
  activeTab: MobileTab
  expanded: boolean
  title: string
  status: string
  tone: string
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
  chispas,
  rateLabel,
  workshopUnlocked,
  onTab,
  onToggleExpanded,
  children,
}: Props) {
  return (
    <section className={`mobile-dock ${expanded ? 'is-expanded' : ''}`} aria-label="Panel de juego">
      <header className="mobile-dock-head">
        <div className="mobile-dock-heading">
          <span className="mobile-dock-title">{title}</span>
          <span className={`mobile-dock-status tone-${tone}`}>{status}</span>
        </div>
        <div className="mobile-dock-actions">
          {workshopUnlocked && (
            <span className="mobile-dock-chispas">
              <b>✦ {chispas.toLocaleString('es-ES')}</b>
              {rateLabel !== '0,0' ? <small>+{rateLabel}/s</small> : null}
            </span>
          )}
          <button
            type="button"
            className="mobile-dock-toggle"
            aria-expanded={expanded}
            aria-label={expanded ? 'Colapsar panel' : 'Expandir panel'}
            onClick={onToggleExpanded}
          >
            {expanded ? '▾' : '▴'}
          </button>
        </div>
      </header>

      <div className="mobile-dock-body">{children}</div>

      <nav className="mobile-nav" aria-label="Secciones del juego">
        {TABS.map((tab) => {
          const disabled = Boolean(tab.needsWorkshop && !workshopUnlocked)
          return (
            <button
              key={tab.id}
              type="button"
              className={`mobile-nav-item ${activeTab === tab.id ? 'is-active' : ''}`}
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

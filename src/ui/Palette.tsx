import type { ChallengeTool } from '../game/challenges'
import SymbolIcon from './SymbolIcon'

export type Tool = ChallengeTool | 'select' | 'erase'

const LABEL: Record<Tool, string> = {
  select: 'Seleccionar',
  wire: 'Cable',
  battery: 'Pila',
  lamp: 'Lámpara',
  resistor: 'Resistencia',
  switch: 'Interruptor',
  probe: 'Sonda',
  erase: 'Borrar',
}

const HOTKEY: Record<Tool, string> = {
  select: '1',
  wire: '2',
  battery: '3',
  lamp: '4',
  resistor: '5',
  switch: '6',
  probe: '7',
  erase: '0',
}

interface Props {
  tools: ChallengeTool[]
  tool: Tool
  coarse?: boolean
  collapsible?: boolean
  collapsed?: boolean
  onToggle?: () => void
  onTool: (tool: Tool) => void
  onRotate: () => void
}

export default function Palette({
  tools,
  tool,
  coarse,
  collapsible,
  collapsed,
  onToggle,
  onTool,
  onRotate,
}: Props) {
  const list: Tool[] = ['select', ...tools, 'erase']
  return (
    <aside className={`panel palette ${collapsed ? 'is-collapsed' : ''}`}>
      {collapsible ? (
        <button
          type="button"
          className="panel-toggle"
          aria-expanded={!collapsed}
          onClick={onToggle}
        >
          <span className="panel-title">Componentes</span>
          <span className="panel-toggle-meta">{collapsed ? LABEL[tool] : ''}</span>
          <span className="panel-toggle-chevron">{collapsed ? '▸' : '▾'}</span>
        </button>
      ) : (
        <div className="panel-title">Componentes</div>
      )}
      {!collapsed && (
        <>
      <div className="palette-list">
        {list.map((item) => (
          <button
            key={item}
            type="button"
            className={`tool ${tool === item ? 'is-active' : ''}`}
            onClick={() => onTool(item)}
          >
            <span className="tool-icon">
              <SymbolIcon kind={item} />
            </span>
            <span className="tool-label">{LABEL[item]}</span>
            <span className="tool-key">{HOTKEY[item]}</span>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-ghost rotate-btn" onClick={onRotate}>
        Rotar <kbd>R</kbd>
      </button>
      <p className="palette-note">
        {coarse
          ? 'Toca para colocar. Toca otra vez la misma pieza para rotarla. Usa Seleccionar para accionar un interruptor.'
          : 'Arrastra para tender cable. Clic derecho borra. Con Seleccionar, clic en un interruptor lo abre o cierra.'}
      </p>
        </>
      )}
    </aside>
  )
}

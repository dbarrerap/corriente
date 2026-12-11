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
  onTool: (tool: Tool) => void
  onRotate: () => void
}

export default function Palette({ tools, tool, coarse, onTool, onRotate }: Props) {
  const list: Tool[] = ['select', ...tools, 'erase']
  return (
    <aside className="panel palette">
      <div className="panel-title">Componentes</div>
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
          ? 'Toca una celda para previsualizar la pieza y confírmala con Colocar. Arrastra el tablero para desplazarlo.'
          : 'Arrastra para tender cable. Clic derecho borra. Clic en un interruptor lo abre o cierra.'}
      </p>
    </aside>
  )
}

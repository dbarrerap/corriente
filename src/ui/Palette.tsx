import { useEffect, useRef } from 'react'
import { RESISTOR_PRESETS } from '../sim/engine'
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
  transistor: 'Transistor',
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
  transistor: '8',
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
  resistorValue: number
  onResistorValue: (value: number) => void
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
  resistorValue,
  onResistorValue,
}: Props) {
  const list: Tool[] = ['select', ...tools, 'erase']
  const resistorRowRef = useRef<HTMLDivElement | null>(null)

  // Al activar Resistencia, la fila se expande y se trae a la vista.
  useEffect(() => {
    if (tool !== 'resistor') return
    const frame = requestAnimationFrame(() => {
      resistorRowRef.current?.scrollIntoView({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [tool])

  return (
    <aside className={`panel palette ${collapsed ? 'is-collapsed' : ''}`} data-tour="palette">
      {collapsible ? (
        <button
          type="button"
          className="panel-toggle"
          aria-expanded={!collapsed}
          onClick={onToggle}
        >
          <span className="panel-title">Componentes</span>
          <span className="panel-toggle-meta">{collapsed ? LABEL[tool] : ''}</span>
        </button>
      ) : (
        <div className="panel-title">Componentes</div>
      )}
      {!collapsed && (
        <>
          <div className="palette-list">
            {list.map((item) => {
              const configurable = item === 'resistor'
              return (
                <div
                  key={item}
                  className={`tool-item ${configurable ? 'is-configurable' : ''}`}
                  ref={configurable ? resistorRowRef : undefined}
                >
                  <button
                    type="button"
                    className={`tool ${tool === item ? 'is-active' : ''}`}
                    data-tour={`tool-${item}`}
                    aria-expanded={configurable ? tool === item : undefined}
                    aria-controls={configurable ? 'resistor-config' : undefined}
                    onClick={() => onTool(item)}
                  >
                    <span className="tool-icon">
                      <SymbolIcon kind={item} />
                    </span>
                    <span className="tool-label">{LABEL[item]}</span>
                    {configurable && (
                      <span className="tool-value">{resistorValue} Ω</span>
                    )}
                    <span className="tool-key">{HOTKEY[item]}</span>
                    {configurable && (
                      <span className="tool-chevron" aria-hidden="true">
                        {tool === item ? '▾' : '▸'}
                      </span>
                    )}
                  </button>

                  {configurable && tool === item && (
                    <div className="tool-config" id="resistor-config">
                      <span className="tool-config-label">Próxima resistencia</span>
                      <div className="resistor-presets">
                        {RESISTOR_PRESETS.map((value) => (
                          <button
                            key={value}
                            type="button"
                            className={`resistor-preset ${resistorValue === value ? 'is-active' : ''}`}
                            onClick={() => onResistorValue(value)}
                          >
                            {value}Ω
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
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

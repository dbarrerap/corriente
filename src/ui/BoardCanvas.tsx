import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Engine } from '../sim/engine'
import { connectedSides } from '../sim/netlist'
import type { Cell } from '../sim/types'

/**
 * Lado de celda en píxeles CSS. La rejilla es 15×15, así que 50 px dan un
 * tablero de 750×750. En escritorio se limita por la altura disponible.
 */
export const CELL = 50
const C = CELL

interface Props {
  engine: Engine
  selected: { x: number; y: number } | null
  coarse: boolean
  onCellDown: (x: number, y: number, button: number) => void
  onCellTap: (x: number, y: number) => void
  onCellDrag: (x: number, y: number) => void
  onHover: (cell: { x: number; y: number } | null) => void
}

const COLORS = {
  bg: '#060a07',
  grid: 'rgba(120, 255, 170, 0.07)',
  wire: '#1b4630',
  wireLive: '#2c7d51',
  flow: '#7dffb2',
  symbol: '#9dffc0',
  symbolDim: '#4f8f6b',
  amber: '#ffb545',
  red: '#ff5d5d',
}

export default function BoardCanvas({
  engine,
  selected,
  coarse,
  onCellDown,
  onCellTap,
  onCellDrag,
  onHover,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const hoverRef = useRef<{ x: number; y: number } | null>(null)
  const paintingRef = useRef(false)
  const lastCellRef = useRef<string>('')
  const touchStartRef = useRef<{ x: number; y: number; id: number } | null>(null)
  const propsRef = useRef({
    engine,
    selected,
    coarse,
    onCellDown,
    onCellTap,
    onCellDrag,
    onHover,
  })
  propsRef.current = {
    engine,
    selected,
    coarse,
    onCellDown,
    onCellTap,
    onCellDrag,
    onHover,
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const board = engine.board
    const W = board.w * CELL
    const H = board.h * CELL
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = W * dpr
    canvas.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    let raf = 0
    const draw = () => {
      const p = propsRef.current
      const b = p.engine.board
      const snap = p.engine.snapshot
      const time = performance.now() / 1000

      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = COLORS.bg
      ctx.fillRect(0, 0, W, H)

      // Rejilla de puntos. El tamaño se adapta para que los puntos sigan
      // viéndose cuando el tablero se escala a pantallas pequeñas.
      const cssWidth = canvas.getBoundingClientRect().width || W
      const dot = Math.max(1.2, (W / cssWidth) * 1.2)
      for (let y = 0; y < b.h; y++) {
        for (let x = 0; x < b.w; x++) {
          ctx.fillStyle = COLORS.grid
          ctx.fillRect(x * C + C / 2 - dot / 2, y * C + C / 2 - dot / 2, dot, dot)
        }
      }

      const live = Math.abs(snap.batteryCurrent) > 0.001
      const intensity = Math.min(1, 0.25 + Math.abs(snap.batteryCurrent) * 1.6)

      // Cables.
      for (let y = 0; y < b.h; y++) {
        for (let x = 0; x < b.w; x++) {
          const cell = b.cells[y * b.w + x]
          if (!cell || cell.kind !== 'wire') continue
          const sides = connectedSides(b, x, y)
          const cx = x * C + C / 2
          const cy = y * C + C / 2
          ctx.lineCap = 'round'
          ctx.strokeStyle = live ? COLORS.wireLive : COLORS.wire
          ctx.lineWidth = 6
          ctx.beginPath()
          for (let s = 0; s < 4; s++) {
            if (!sides[s]) continue
            ctx.moveTo(cx, cy)
            ctx.lineTo(cx + [(-1 / 2), 1 / 2, 0, 0][s] * C, cy + [0, 0, -1 / 2, 1 / 2][s] * C)
          }
          ctx.stroke()

          if (live) {
            ctx.save()
            ctx.strokeStyle = COLORS.flow
            ctx.globalAlpha = 0.35 + intensity * 0.55
            ctx.lineWidth = 2
            ctx.setLineDash([3, 9])
            ctx.lineDashOffset = -(time * 46 * Math.min(3, 0.4 + Math.abs(snap.batteryCurrent) * 6))
            ctx.beginPath()
            for (let s = 0; s < 4; s++) {
              if (!sides[s]) continue
              ctx.moveTo(cx, cy)
              ctx.lineTo(cx + [(-1 / 2), 1 / 2, 0, 0][s] * C, cy + [0, 0, -1 / 2, 1 / 2][s] * C)
            }
            ctx.stroke()
            ctx.restore()
          }

          if (!sides.some(Boolean)) {
            ctx.fillStyle = COLORS.wire
            ctx.beginPath()
            ctx.arc(cx, cy, 2.5, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }

      // Componentes.
      for (let y = 0; y < b.h; y++) {
        for (let x = 0; x < b.w; x++) {
          const cell = b.cells[y * b.w + x]
          if (!cell || cell.kind === 'wire') continue
          const brightness = cell.kind === 'lamp' ? snap.brightness[y * b.w + x] : 0
          const readout = snap.readouts[y * b.w + x]
          const power = readout?.power ?? 0
          if (brightness > 0.02) {
            const cx = x * C + C / 2
            const cy = y * C + C / 2
            const radius = C * (0.9 + brightness * 0.9)
            const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius)
            grad.addColorStop(0, `rgba(255, 228, 150, ${Math.min(0.75, 0.18 + brightness * 0.6)})`)
            grad.addColorStop(1, 'rgba(255, 190, 90, 0)')
            ctx.fillStyle = grad
            ctx.beginPath()
            ctx.arc(cx, cy, radius, 0, Math.PI * 2)
            ctx.fill()
          }
          drawComponent(ctx, cell, x, y, brightness, power, readout?.on ?? false)
        }
      }

      // Selección y hover.
      const p2 = propsRef.current
      if (p2.selected) strokeCell(ctx, p2.selected.x, p2.selected.y, COLORS.amber, 2)
      const hover = hoverRef.current
      if (hover && !(p2.selected && p2.selected.x === hover.x && p2.selected.y === hover.y)) {
        strokeCell(ctx, hover.x, hover.y, 'rgba(157,255,192,0.35)', 1)
      }

      // Sonda de medida.
      if (b.probe != null) {
        const px = (b.probe % b.w) * C + C / 2
        const py = Math.floor(b.probe / b.w) * C + C / 2
        ctx.save()
        ctx.strokeStyle = COLORS.amber
        ctx.fillStyle = COLORS.amber
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(px, py, 4.5, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(px, py - 4.5)
        ctx.lineTo(px, py - 15)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(px, py - 15)
        ctx.lineTo(px + 11, py - 12)
        ctx.lineTo(px, py - 9)
        ctx.closePath()
        ctx.fill()
        ctx.restore()

        const label =
          snap.probeVoltage == null ? '—' : `${Math.abs(snap.probeVoltage).toFixed(2)} V`
        ctx.font = '700 11px ui-monospace, Menlo, monospace'
        const lw = ctx.measureText(label).width + 10
        let lx = px - lw / 2
        let ly = py - 38
        lx = Math.max(4, Math.min(W - lw - 4, lx))
        if (ly < 2) ly = py + 16
        ctx.fillStyle = 'rgba(24, 16, 4, 0.94)'
        ctx.strokeStyle = 'rgba(255, 181, 69, 0.6)'
        ctx.lineWidth = 1
        roundRect(ctx, lx, ly, lw, 17, 4)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = COLORS.amber
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'left'
        ctx.fillText(label, lx + 5, ly + 9)
      }

      // Cortocircuito.
      if (snap.shortCircuit) {
        const pulse = 0.25 + Math.sin(time * 8) * 0.15
        ctx.strokeStyle = `rgba(255, 93, 93, ${pulse + 0.25})`
        ctx.lineWidth = 3
        ctx.strokeRect(2, 2, W - 4, H - 4)
      }

      // Etiqueta de tensión bajo el cursor.
      if (hover && b.probe !== hover.y * b.w + hover.x) {
        const readout = snap.readouts[hover.y * b.w + hover.x]
        const cell = b.cells[hover.y * b.w + hover.x]
        if (readout && cell) {
          const value = cell.kind === 'wire' ? readout.nodeVoltage : readout.voltage
          const text = `${Math.abs(value).toFixed(2)} V`
          ctx.font = '600 11px ui-monospace, Menlo, monospace'
          const tw = ctx.measureText(text).width + 10
          let tx = hover.x * C + C / 2 - tw / 2
          let ty = hover.y * C - 20
          if (ty < 4) ty = hover.y * C + C + 6
          tx = Math.max(4, Math.min(W - tw - 4, tx))
          ctx.fillStyle = 'rgba(6, 16, 10, 0.92)'
          ctx.strokeStyle = 'rgba(125, 255, 178, 0.35)'
          ctx.lineWidth = 1
          roundRect(ctx, tx, ty, tw, 17, 4)
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = COLORS.symbol
          ctx.textBaseline = 'middle'
          ctx.fillText(text, tx + 5, ty + 9)
        }
      }

      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [engine, engine.board.w, engine.board.h])

  const toCell = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * engine.board.w)
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * engine.board.h)
    if (x < 0 || y < 0 || x >= engine.board.w || y >= engine.board.h) return null
    return { x, y }
  }

  return (
    <canvas
      ref={canvasRef}
      className="board"
      data-tour="board"
      style={{
        aspectRatio: `${engine.board.w} / ${engine.board.h}`,
        touchAction: coarse ? 'pan-x pan-y' : 'none',
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        const cell = toCell(e)
        if (!cell) return
        if (coarse && e.pointerType !== 'mouse') {
          // En táctil no se pinta al arrastrar: se toca para previsualizar y se
          // confirma. Así el dedo puede desplazar el tablero con zoom.
          touchStartRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
          hoverRef.current = cell
          propsRef.current.onHover(cell)
          return
        }
        e.currentTarget.setPointerCapture(e.pointerId)
        paintingRef.current = true
        lastCellRef.current = `${cell.x},${cell.y}`
        propsRef.current.onCellDown(cell.x, cell.y, e.button)
      }}
      onPointerMove={(e) => {
        const cell = toCell(e)
        hoverRef.current = cell
        propsRef.current.onHover(cell)
        const start = touchStartRef.current
        if (start) {
          const moved =
            Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10
          if (moved) paintingRef.current = true
          return
        }
        if (!paintingRef.current || !cell) return
        const key = `${cell.x},${cell.y}`
        if (key === lastCellRef.current) return
        lastCellRef.current = key
        propsRef.current.onCellDrag(cell.x, cell.y)
      }}
      onPointerUp={(e) => {
        const start = touchStartRef.current
        if (start && start.id === e.pointerId) {
          const moved =
            Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10
          touchStartRef.current = null
          paintingRef.current = false
          if (!moved) {
            const cell = toCell(e)
            if (cell) propsRef.current.onCellTap(cell.x, cell.y)
          }
          hoverRef.current = null
          propsRef.current.onHover(null)
          return
        }
        paintingRef.current = false
      }}
      onPointerCancel={() => {
        touchStartRef.current = null
        paintingRef.current = false
      }}
      onPointerLeave={() => {
        paintingRef.current = false
        hoverRef.current = null
        propsRef.current.onHover(null)
      }}
    />
  )
}

function strokeCell(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  roundRect(ctx, x * C + 2, y * C + 2, C - 4, C - 4, 5)
  ctx.stroke()
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawComponent(
  ctx: CanvasRenderingContext2D,
  cell: Cell,
  x: number,
  y: number,
  brightness: number,
  power: number,
  on = false,
) {
  const cx = x * C + C / 2
  const cy = y * C + C / 2
  ctx.save()
  ctx.translate(cx, cy)
  if (cell.rot === 1) ctx.rotate(Math.PI / 2)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 2
  ctx.strokeStyle = cell.burned ? COLORS.red : COLORS.symbol
  ctx.shadowColor = cell.burned ? COLORS.red : 'rgba(125, 255, 178, 0.45)'
  ctx.shadowBlur = 7
  const half = C / 2

  switch (cell.kind) {
    case 'battery': {
      ctx.beginPath()
      ctx.moveTo(-half, 0)
      ctx.lineTo(-5, 0)
      ctx.moveTo(5, 0)
      ctx.lineTo(half, 0)
      ctx.stroke()
      // Placa larga (positivo) y placa corta (negativo).
      ctx.beginPath()
      ctx.moveTo(-5, -11)
      ctx.lineTo(-5, 11)
      ctx.stroke()
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(5, -6)
      ctx.lineTo(5, 6)
      ctx.stroke()
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(-12, -9)
      ctx.lineTo(-8, -9)
      ctx.moveTo(-10, -11)
      ctx.lineTo(-10, -7)
      ctx.stroke()
      break
    }
    case 'lamp': {
      ctx.beginPath()
      ctx.moveTo(-half, 0)
      ctx.lineTo(-8, 0)
      ctx.moveTo(8, 0)
      ctx.lineTo(half, 0)
      ctx.stroke()
      const r = 8
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-r * 0.7, -r * 0.7)
      ctx.lineTo(r * 0.7, r * 0.7)
      ctx.moveTo(r * 0.7, -r * 0.7)
      ctx.lineTo(-r * 0.7, r * 0.7)
      ctx.stroke()
      if (cell.burned) {
        ctx.strokeStyle = COLORS.red
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.moveTo(-11, 11)
        ctx.lineTo(11, -11)
        ctx.stroke()
      } else if (brightness > 0.05) {
        ctx.fillStyle = `rgba(255, 226, 150, ${Math.min(0.85, brightness)})`
        ctx.beginPath()
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'resistor': {
      const heat = Math.min(1, power / 0.5)
      ctx.strokeStyle = heat > 0.2 ? COLORS.amber : COLORS.symbol
      ctx.beginPath()
      ctx.moveTo(-half, 0)
      ctx.lineTo(-12, 0)
      ctx.moveTo(12, 0)
      ctx.lineTo(half, 0)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-12, 0)
      ctx.lineTo(-9, -6)
      ctx.lineTo(-3, 6)
      ctx.lineTo(3, -6)
      ctx.lineTo(9, 6)
      ctx.lineTo(12, 0)
      ctx.stroke()
      break
    }
    case 'switch': {
      ctx.beginPath()
      ctx.moveTo(-half, 0)
      ctx.lineTo(-7, 0)
      ctx.moveTo(7, 0)
      ctx.lineTo(half, 0)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(-7, 0, 1.8, 0, Math.PI * 2)
      ctx.arc(7, 0, 1.8, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = cell.closed ? COLORS.symbol : COLORS.amber
      ctx.beginPath()
      ctx.moveTo(-7, 0)
      ctx.lineTo(7, cell.closed ? 0 : -10)
      ctx.stroke()
      break
    }
    case 'transistor': {
      ctx.strokeStyle = on ? COLORS.flow : COLORS.symbolDim
      ctx.beginPath()
      ctx.moveTo(-half, 0)
      ctx.lineTo(-7, 0)
      ctx.moveTo(-7, -10)
      ctx.lineTo(-7, 10)
      // Colector (arriba) y emisor (abajo).
      ctx.moveTo(-7, -4)
      ctx.lineTo(4, -13)
      ctx.lineTo(0, -half)
      ctx.moveTo(-7, 4)
      ctx.lineTo(4, 13)
      ctx.lineTo(0, half)
      ctx.stroke()
      // Flecha del emisor.
      ctx.beginPath()
      ctx.moveTo(4, 13)
      ctx.lineTo(0, 9)
      ctx.moveTo(4, 13)
      ctx.lineTo(1, 10)
      ctx.stroke()
      break
    }
  }

  // Terminales visibles y marca de orientación (pin 1). Al rotar, la marca y
  // los bornes giran con la pieza: en tablet se distingue horizontal de vertical.
  ctx.shadowBlur = 0
  ctx.fillStyle = COLORS.symbolDim
  const terminals =
    cell.kind === 'transistor'
      ? [
          [-half, 0],
          [0, -half],
          [0, half],
        ]
      : [
          [-half, 0],
          [half, 0],
        ]
  for (const [tx, ty] of terminals) {
    ctx.beginPath()
    ctx.arc(tx, ty, 2.6, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = COLORS.amber
  ctx.beginPath()
  ctx.arc(-half + 5, -half + 5, 2, 0, Math.PI * 2)
  ctx.fill()

  if (cell.kind === 'resistor' && cell.value) {
    ctx.restore()
    ctx.save()
    ctx.shadowBlur = 0
    ctx.fillStyle = 'rgba(157, 255, 192, 0.7)'
    ctx.font = '9px ui-monospace, Menlo, monospace'
    ctx.textAlign = 'center'
    ctx.fillText(`${cell.value}Ω`, cx, cy + C / 2 - 1)
  }
  ctx.restore()
}

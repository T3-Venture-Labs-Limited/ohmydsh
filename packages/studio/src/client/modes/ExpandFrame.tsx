// Expand (outpaint): the picture inside a grown canvas with a drag handle on each side and a pixel readout. The padding per side is the
// state; the parent turns it into api.expand once it settles. The scale is frozen while a handle is dragged so the pointer keeps hold of it.
import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { fileUrl } from '../workbench/api.js'
import type { AssetRecord } from '../workbench/types.js'
import { canvasSize, expandScale, isPadded, PAD_SIDE_MAX, setSide, SIDES, type Pad, type Side } from './expand.js'
import { tm } from './i18n.js'

export interface ExpandFrameProps {
  asset: AssetRecord
  pad: Pad
  onPad: (pad: Pad) => void
  /** Space the grown canvas may fill. */
  box: { width: number; height: number }
  disabled?: boolean
  children?: ReactNode
}

const SIDE_KEY: Record<Side, 'sideTop' | 'sideRight' | 'sideBottom' | 'sideLeft'> = { top: 'sideTop', right: 'sideRight', bottom: 'sideBottom', left: 'sideLeft' }
/** Arrow key that grows a side. */
const GROW_KEY: Record<Side, string> = { top: 'ArrowUp', right: 'ArrowRight', bottom: 'ArrowDown', left: 'ArrowLeft' }
const SHRINK_KEY: Record<Side, string> = { top: 'ArrowDown', right: 'ArrowLeft', bottom: 'ArrowUp', left: 'ArrowRight' }

export function ExpandFrame({ asset, pad, onPad, box, disabled = false, children }: ExpandFrameProps) {
  const w = asset.width ?? 1024; const h = asset.height ?? 1024
  const [frozen, setFrozen] = useState<number | undefined>()
  const [active, setActive] = useState<Side | undefined>()
  const drag = useRef<{ side: Side; startPad: number; x: number; y: number; scale: number } | undefined>(undefined)
  const scale = frozen ?? expandScale(w, h, pad, box)
  const size = canvasSize(w, h, pad)

  /** Largest pad of a side that still fits the visible box at the drag's scale. */
  const roomFor = (side: Side, at: number): number => {
    const horizontal = side === 'left' || side === 'right'
    const opposite = side === 'left' ? pad.right : side === 'right' ? pad.left : side === 'top' ? pad.bottom : pad.top
    const visible = Math.floor(((horizontal ? box.width : box.height) - 24) / at)
    return Math.max(0, visible - (horizontal ? w : h) - opposite)
  }
  const apply = (side: Side, value: number, at: number): void => { onPad(setSide(pad, side, Math.min(value, roomFor(side, at)), w, h)) }

  const onDown = (side: Side) => (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (disabled || event.button !== 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = { side, startPad: pad[side], x: event.clientX, y: event.clientY, scale }
    setFrozen(scale); setActive(side)
  }
  const onMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const d = drag.current
    if (d === undefined) return
    const dx = event.clientX - d.x; const dy = event.clientY - d.y
    const outward = d.side === 'top' ? -dy : d.side === 'bottom' ? dy : d.side === 'left' ? -dx : dx
    apply(d.side, d.startPad + outward / d.scale, d.scale)
  }
  const onUp = (): void => { drag.current = undefined; setFrozen(undefined); setActive(undefined) }
  const onKey = (side: Side) => (event: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled) return
    const step = event.shiftKey ? 64 : 8
    if (event.key === GROW_KEY[side]) { event.preventDefault(); apply(side, pad[side] + step, scale) }
    else if (event.key === SHRINK_KEY[side]) { event.preventDefault(); apply(side, pad[side] - step, scale) }
    else if (event.key === 'Home') { event.preventDefault(); apply(side, 0, scale) }
  }

  return (
    <div className="svm-expand" style={{ width: Math.round(size.width * scale), height: Math.round(size.height * scale) }} data-expand="" data-padded={isPadded(pad) ? 'true' : undefined} data-disabled={disabled ? 'true' : undefined}>
      <div className="svm-expand-grow" aria-hidden="true" />
      <img src={fileUrl(asset.id)} alt={tm('sourceImageAlt')} draggable={false} style={{ left: pad.left * scale, top: pad.top * scale, width: w * scale, height: h * scale }} />
      {SIDES.map((side) => (
        <div key={side} role="slider" tabIndex={disabled ? -1 : 0} className="svm-handle" data-side={side} data-active={active === side ? 'true' : undefined}
          aria-label={tm('expandHandle', { side: tm(SIDE_KEY[side]) })} aria-orientation={side === 'top' || side === 'bottom' ? 'vertical' : 'horizontal'} aria-valuemin={0} aria-valuemax={PAD_SIDE_MAX} aria-valuenow={pad[side]} aria-valuetext={tm('expandPad', { n: pad[side] })} aria-disabled={disabled || undefined}
          onPointerDown={onDown(side)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey(side)}>
          <span className="svm-handle-grip" />
          {(pad[side] > 0 || active === side) && <span className="svm-handle-v">{tm('expandPad', { n: pad[side] })}</span>}
        </div>
      ))}
      {children}
    </div>
  )
}

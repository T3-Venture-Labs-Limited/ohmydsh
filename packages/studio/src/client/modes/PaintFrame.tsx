// The picture with its mask overlay: pointer painting (brush / eraser), the brush ring that follows the pointer, and the translucent mask.
// The mask itself lives in the MaskPainter (mask-painter.ts); this component draws it and turns pointer moves into strokes.
import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { fileUrl } from '../workbench/api.js'
import { clampPoint, type MaskOp } from '../workbench/mask-canvas.js'
import type { AssetRecord } from '../workbench/types.js'
import { tm } from './i18n.js'
import type { MaskPainter, Tool } from './mask-painter.js'

export interface PaintFrameProps {
  asset: AssetRecord
  width: number
  height: number
  painter: MaskPainter | undefined
  /** Bumped whenever the painter changed: redraw. */
  tick: number
  tool: Tool
  /** Brush size in working pixels (the prompt contract's `brush_size`). */
  brush: number
  /** Painting allowed (the source is on show, an inpaint mode, no job running). */
  paintable: boolean
  showMask: boolean
  /** Called after a stroke was committed. */
  onChange: () => void
  /** A job is running on this picture. */
  busy?: boolean
  children?: ReactNode
}

export function PaintFrame({ asset, width, height, painter, tick, tool, brush, paintable, showMask, onChange, busy = false, children }: PaintFrameProps) {
  const view = useRef<HTMLCanvasElement>(null)
  const ring = useRef<HTMLSpanElement>(null)
  const draft = useRef<MaskOp | undefined>(undefined)
  const redraw = (): void => { if (view.current !== null && painter !== undefined) painter.draw(view.current, draft.current) }
  useEffect(redraw, [painter, tick, showMask]) // eslint-disable-line react-hooks/exhaustive-deps

  const scale = painter === undefined ? 1 : width / painter.width
  const diameter = Math.max(4, brush * scale)
  const canPaint = paintable && showMask && painter !== undefined && (tool === 'brush' || tool === 'eraser')

  const point = (event: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = event.currentTarget.getBoundingClientRect()
    const w = painter?.width ?? 1; const h = painter?.height ?? 1
    return clampPoint(((event.clientX - rect.left) / Math.max(1, rect.width)) * w, ((event.clientY - rect.top) / Math.max(1, rect.height)) * h, w, h)
  }
  const moveRing = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const el = ring.current
    if (el === null) return
    const rect = event.currentTarget.getBoundingClientRect()
    el.style.transform = `translate(${String(event.clientX - rect.left - diameter / 2)}px, ${String(event.clientY - rect.top - diameter / 2)}px)`
    el.style.opacity = '1'
  }
  const onDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (!canPaint || event.button !== 0) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    draft.current = { type: 'stroke', erase: tool === 'eraser', size: brush, pts: [point(event)] }
    redraw()
  }
  const onMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (canPaint) moveRing(event)
    const op = draft.current
    if (op === undefined || op.type !== 'stroke') return
    const p = point(event)
    const last = op.pts[op.pts.length - 1]
    if (last !== undefined && Math.hypot(p[0] - last[0], p[1] - last[1]) < 1) return
    draft.current = { ...op, pts: [...op.pts, p] }
    redraw()
  }
  const finish = (): void => {
    const op = draft.current
    draft.current = undefined
    if (op === undefined || painter === undefined) return
    painter.commit(op)
    redraw()
    onChange()
  }

  return (
    <div className="svm-frame" style={{ width, height }} data-busy={busy ? 'true' : undefined} data-paintable={canPaint ? 'true' : undefined} data-active-tool={tool}>
      <img src={fileUrl(asset.id)} alt={tm('sourceImageAlt')} draggable={false} />
      {painter !== undefined && (
        <canvas ref={view} className="svm-mask" width={painter.width} height={painter.height} role="img" aria-label={tm('canvasAria')} data-mask="" data-hidden={showMask ? undefined : 'true'}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={finish} onPointerCancel={finish}
          onPointerLeave={() => { if (ring.current !== null) ring.current.style.opacity = '0' }} />
      )}
      {canPaint && <span ref={ring} className="svm-ring" data-ring-tool={tool} style={{ width: diameter, height: diameter }} aria-hidden="true" />}
      {children}
    </div>
  )
}

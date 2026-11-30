// Expand (outpaint) frame maths: padding per side in source pixels, the display scale, snapping, limits. Pure.
import { clamp } from './zoom.js'

export interface Pad { top: number; right: number; bottom: number; left: number }
export type Side = keyof Pad
export const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left']
export const NO_PAD: Pad = { top: 0, right: 0, bottom: 0, left: 0 }
/** Largest growth of one side and of the whole canvas (the host's limits; see workbench/mask-editor.tsx). */
export const PAD_SIDE_MAX = 4096
export const CANVAS_MAX = 8192
/** Pads snap to this many pixels (models want sizes in multiples of 8). */
export const PAD_STEP = 8

export const padTotal = (pad: Pad): number => pad.top + pad.right + pad.bottom + pad.left
export const isPadded = (pad: Pad): boolean => padTotal(pad) > 0
export const sameSize = (a: Pad, b: Pad): boolean => SIDES.every((side) => a[side] === b[side])
export const canvasSize = (w: number, h: number, pad: Pad): { width: number; height: number } => ({ width: w + pad.left + pad.right, height: h + pad.top + pad.bottom })

export const snapPad = (value: number, step: number = PAD_STEP): number => Math.max(0, Math.round(value / step) * step)

/** Set one side, snapped and clamped so the whole canvas stays within CANVAS_MAX. */
export function setSide(pad: Pad, side: Side, value: number, w: number, h: number): Pad {
  const horizontal = side === 'left' || side === 'right'
  const opposite = side === 'left' ? pad.right : side === 'right' ? pad.left : side === 'top' ? pad.bottom : pad.top
  const room = (horizontal ? CANVAS_MAX - w : CANVAS_MAX - h) - opposite
  const next = clamp(snapPad(value), 0, Math.max(0, Math.min(PAD_SIDE_MAX, room)))
  return pad[side] === next ? pad : { ...pad, [side]: next }
}

/** Why the current pads cannot be sent, if they cannot. */
export function padProblem(pad: Pad, w: number, h: number): 'none' | 'too-big' | undefined {
  if (!isPadded(pad)) return 'none'
  const size = canvasSize(w, h, pad)
  return size.width > CANVAS_MAX || size.height > CANVAS_MAX ? 'too-big' : undefined
}

/** Scale that fits the grown canvas in `box` with `margin` px left around for the handles. */
export function expandScale(w: number, h: number, pad: Pad, box: { width: number; height: number }, margin = 44): number {
  const size = canvasSize(w, h, pad)
  const room = { width: Math.max(40, box.width - margin * 2), height: Math.max(40, box.height - margin * 2) }
  return Math.min(room.width / size.width, room.height / size.height)
}

/** Distance dragged outward from an edge (screen px) to pad px. `outward` is the signed drag along the side's outward normal. */
export const padFromDrag = (startPad: number, outwardPx: number, scale: number): number => (scale > 0 ? startPad + outwardPx / scale : startPad)

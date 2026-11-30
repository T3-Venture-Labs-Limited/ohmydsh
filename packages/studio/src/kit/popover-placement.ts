// Deterministic popover placement from measured boxes: preferred side, flip to the roomier side when it does not fit,
// then shift along the cross axis so the card stays inside the viewport. Same approach as tooltip-placement.ts (copied
// from the DSH primitives), extended with logical sides, alignment and size caps because popovers hold interactive content.

/** Logical side: `start`/`end` follow the writing direction (left/right in LTR). */
export type PopoverSide = 'top' | 'bottom' | 'start' | 'end'
export type PopoverAlign = 'start' | 'center' | 'end'
/** Physical side a placement resolved to (what CSS and `data-side` talk about). */
export type PhysicalSide = 'top' | 'bottom' | 'left' | 'right'

export interface PlaceBox {
  left: number
  right: number
  top: number
  bottom: number
}

export interface PlacePopoverInput {
  anchor: PlaceBox
  /** Natural (uncapped) size of the popover. */
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
  side: PopoverSide
  align: PopoverAlign
  /** Space between anchor and popover. */
  gap: number
  /** Minimum distance to every viewport edge. */
  margin: number
  /** Extra top inset, e.g. the app's title bar (`--dsh-frame-overlay-top`); never smaller than `margin`. */
  marginTop?: number
  rtl?: boolean
}

export interface PopoverPlacement {
  left: number
  top: number
  /** Size after capping to the room that is left on the chosen side. */
  width: number
  height: number
  maxWidth: number
  maxHeight: number
  side: PhysicalSide
  /** The preferred side had no room, so the opposite one was used. */
  flipped: boolean
  /** The cross-axis position was moved to stay inside the viewport. */
  shifted: boolean
}

const opposite: Record<PhysicalSide, PhysicalSide> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }

function toPhysical(side: PopoverSide, rtl: boolean): PhysicalSide {
  if (side === 'top' || side === 'bottom') return side
  return (side === 'start') !== rtl ? 'left' : 'right'
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, Math.max(min, max)))

/** Place a popover around an anchor, flipping and shifting to keep it inside the viewport. */
export function placePopover(input: PlacePopoverInput): PopoverPlacement {
  const { anchor: a, viewportWidth: vw, viewportHeight: vh, gap, margin, align } = input
  const rtl = input.rtl === true
  const top = Math.max(margin, input.marginTop ?? margin)
  const maxWidth = Math.max(0, vw - margin * 2)
  const maxHeight = Math.max(0, vh - top - margin)
  let width = Math.min(input.width, maxWidth)
  let height = Math.min(input.height, maxHeight)

  const preferred = toPhysical(input.side, rtl)
  const space: Record<PhysicalSide, number> = {
    top: a.top - gap - top,
    bottom: vh - margin - a.bottom - gap,
    left: a.left - gap - margin,
    right: vw - margin - a.right - gap,
  }
  const vertical = (side: PhysicalSide): boolean => side === 'top' || side === 'bottom'
  const need = vertical(preferred) ? height : width

  let side = preferred
  if (space[preferred] < need && (space[opposite[preferred]] >= need || space[opposite[preferred]] > space[preferred])) side = opposite[preferred]
  const flipped = side !== preferred

  let capWidth = maxWidth
  let capHeight = maxHeight
  if (vertical(side)) {
    capHeight = Math.max(0, Math.min(maxHeight, space[side]))
    height = Math.min(height, capHeight)
  } else {
    capWidth = Math.max(0, Math.min(maxWidth, space[side]))
    width = Math.min(width, capWidth)
  }

  let left: number
  let topPx: number
  let shifted: boolean
  if (vertical(side)) {
    topPx = side === 'bottom' ? a.bottom + gap : a.top - gap - height
    const desired = align === 'center'
      ? (a.left + a.right - width) / 2
      : (align === 'start') !== rtl ? a.left : a.right - width
    left = clamp(desired, margin, vw - margin - width)
    shifted = Math.abs(left - desired) > 0.5
  } else {
    left = side === 'right' ? a.right + gap : a.left - gap - width
    const desired = align === 'center'
      ? (a.top + a.bottom - height) / 2
      : align === 'start' ? a.top : a.bottom - height
    topPx = clamp(desired, top, vh - margin - height)
    shifted = Math.abs(topPx - desired) > 0.5
  }
  return { left, top: topPx, width, height, maxWidth: capWidth, maxHeight: capHeight, side, flipped, shifted }
}

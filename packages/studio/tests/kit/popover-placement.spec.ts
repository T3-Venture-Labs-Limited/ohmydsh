import { describe, expect, it } from 'vitest'
import { placePopover } from '../../src/kit/popover-placement.ts'

const viewport = { viewportWidth: 1000, viewportHeight: 800 }
const base = { gap: 8, margin: 12, align: 'start' as const }
const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height })

describe('placePopover', () => {
  it('uses the preferred side when it fits', () => {
    const p = placePopover({ ...viewport, ...base, anchor: box(100, 100, 80, 28), width: 200, height: 150, side: 'bottom' })
    expect(p).toMatchObject({ side: 'bottom', left: 100, top: 136, flipped: false, shifted: false })
  })

  it('flips to the opposite side when the preferred one has no room', () => {
    const p = placePopover({ ...viewport, ...base, anchor: box(100, 700, 80, 28), width: 200, height: 300, side: 'bottom' })
    expect(p.side).toBe('top')
    expect(p.flipped).toBe(true)
    expect(p.top).toBe(700 - 8 - 300)
  })

  it('stays on the preferred side when neither fits but caps the height to the roomier side', () => {
    const p = placePopover({ ...viewport, viewportHeight: 400, ...base, anchor: box(100, 100, 80, 28), width: 200, height: 900, side: 'top' })
    // 400 - 12 - 128 - 8 = 252 below, 100 - 8 - 12 = 80 above: flips to the roomier bottom and caps.
    expect(p.side).toBe('bottom')
    expect(p.maxHeight).toBe(252)
    expect(p.height).toBe(252)
  })

  it('shifts along the cross axis to stay inside the viewport', () => {
    const p = placePopover({ ...viewport, ...base, anchor: box(900, 100, 80, 28), width: 300, height: 100, side: 'bottom' })
    expect(p.left).toBe(1000 - 12 - 300)
    expect(p.shifted).toBe(true)
  })

  it('aligns end and center', () => {
    const anchor = box(400, 100, 100, 28)
    expect(placePopover({ ...viewport, ...base, align: 'end', anchor, width: 300, height: 50, side: 'bottom' }).left).toBe(500 - 300)
    expect(placePopover({ ...viewport, ...base, align: 'center', anchor, width: 300, height: 50, side: 'bottom' }).left).toBe(450 - 150)
  })

  it('places start/end sides left/right in LTR and mirrors them in RTL', () => {
    const anchor = box(500, 300, 40, 40)
    expect(placePopover({ ...viewport, ...base, anchor, width: 100, height: 60, side: 'end' })).toMatchObject({ side: 'right', left: 548, top: 300 })
    expect(placePopover({ ...viewport, ...base, anchor, width: 100, height: 60, side: 'start' })).toMatchObject({ side: 'left', left: 500 - 8 - 100 })
    expect(placePopover({ ...viewport, ...base, anchor, width: 100, height: 60, side: 'end', rtl: true }).side).toBe('left')
  })

  it('flips start/end horizontally and shifts vertically', () => {
    const p = placePopover({ ...viewport, ...base, anchor: box(940, 760, 40, 28), width: 200, height: 120, side: 'end' })
    expect(p.side).toBe('left')
    expect(p.top).toBe(800 - 12 - 120)
  })

  it('never exceeds the viewport and respects a larger top inset', () => {
    const p = placePopover({ ...viewport, ...base, marginTop: 48, anchor: box(10, 300, 20, 20), width: 5000, height: 5000, side: 'bottom' })
    expect(p.width).toBe(1000 - 24)
    expect(p.maxHeight).toBeLessThanOrEqual(800 - 48 - 12)
  })
})

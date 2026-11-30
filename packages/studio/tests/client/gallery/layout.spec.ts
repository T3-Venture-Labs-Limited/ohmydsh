import { describe, expect, it } from 'vitest'
import { GAP, HEADER_HEIGHT, anchorAt, anchorShift, aspectOf, dayKey, dayLabel, justifyRows, layoutSections, locate, renderedTileCount, verticalNeighbour, visibleRows, visibleSections } from '../../../src/client/gallery/layout.js'

const ars = (n: number): number[] => Array.from({ length: n }, (_, i) => [1.5, 1, 0.75, 1.78, 1.33][i % 5]!)

describe('justified rows', () => {
  it('stretches every full row to exactly the container width and keeps the height near the target', () => {
    const rows = justifyRows(ars(40), 1000, 200, GAP)
    for (const row of rows.slice(0, -1)) {
      expect(row.stretched).toBe(true)
      expect(row.widths.reduce((a, b) => a + b, 0) + GAP * (row.widths.length - 1)).toBe(1000)
      expect(row.height).toBeGreaterThan(120)
      expect(row.height).toBeLessThan(290)
    }
  })
  it('does not stretch the last row: target height, natural widths, left aligned', () => {
    const rows = justifyRows([1, 1], 1000, 200, GAP)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ stretched: false, height: 200, widths: [200, 200] })
  })
  it('keeps aspect ratios (width / height within a pixel of the ratio)', () => {
    const input = ars(23)
    const rows = justifyRows(input, 800, 160, GAP)
    for (const row of rows) row.widths.forEach((w, k) => { expect(Math.abs(w / row.height - input[row.start + k]!)).toBeLessThan(0.05 + 1.5 / row.height) })
    expect(rows.reduce((n, r) => n + r.widths.length, 0)).toBe(23)
  })
  it('a lone panorama fills the row and never overflows', () => {
    const rows = justifyRows([4], 600, 300, GAP)
    expect(rows[0]!.widths[0]).toBeLessThanOrEqual(600)
    expect(rows[0]!.height).toBe(150)
  })
  it('is empty without a width, and aspect falls back by kind', () => {
    expect(justifyRows([1], 0, 200)).toEqual([])
    expect(aspectOf({ kind: 'video' })).toBeCloseTo(16 / 9)
    expect(aspectOf({ kind: 'image' })).toBe(1)
    expect(aspectOf({ kind: 'image', width: 100, height: 1000 })).toBe(0.25)
  })
})

describe('days', () => {
  const noon = new Date(2026, 10, 30, 12).getTime()
  it('labels Today, Yesterday and "Mon 24 Nov" (year only when it differs)', () => {
    expect(dayLabel(dayKey(noon), noon)).toBe('Today')
    expect(dayLabel(dayKey(noon - 86_400_000), noon)).toBe('Yesterday')
    expect(dayLabel(dayKey(new Date(2026, 10, 24, 9).getTime()), noon)).toBe('Tue 24 Nov')
    expect(dayLabel(dayKey(new Date(2025, 10, 24, 9).getTime()), noon)).toBe('Mon 24 Nov 2025')
  })
})

const make = (n: number, perDay = 40) => Array.from({ length: n }, (_, i) => ({ id: `a${String(i)}`, kind: 'image' as const, width: 100 * (1 + (i % 4)), height: 100 * (1 + ((i + 1) % 3)), createdAt: new Date(2026, 10, 30, 12).getTime() - Math.floor(i / perDay) * 86_400_000 - i }))

describe('sections and the virtualisation window', () => {
  it('groups by local day, in order, with consistent geometry', () => {
    const layout = layoutSections(make(100, 40), 1000, 200)
    expect(layout.sections.map((s) => s.count)).toEqual([40, 40, 20])
    let top = 0
    for (const s of layout.sections) { expect(s.top).toBe(top); top += s.height }
    expect(layout.height).toBe(top)
    expect(layout.sections[0]!.rows[0]!.tiles[0]!.index).toBe(0)
  })
  it('renders only the window around the viewport for thousands of items', () => {
    const items = make(5000, 50)
    const layout = layoutSections(items, 1000, 200)
    expect(layout.height).toBeGreaterThan(50_000)
    const top = renderedTileCount(layout, 0, 800, 600)
    const mid = renderedTileCount(layout, layout.height / 2, 800, 600)
    expect(top).toBeGreaterThan(0)
    expect(top).toBeLessThan(120)
    expect(mid).toBeLessThan(120)
    const range = visibleSections(layout, layout.height / 2, 800, 600)
    expect(range.to - range.from).toBeLessThan(4)
    // rows inside one big section are windowed too
    const big = layoutSections(make(2000, 5000), 1000, 200)
    const section = big.sections[0]!
    const rr = visibleRows(section, 20_000, 800, 600)
    expect(rr.to - rr.from).toBeLessThan(15)
    expect(rr.from).toBeGreaterThan(30)
  })
  it('locates tiles and walks vertically to the nearest tile in the next row', () => {
    const layout = layoutSections(make(30, 100), 1000, 200)
    const at = locate(layout)
    const first = layout.sections[0]!.rows[0]!.tiles[0]!
    expect(at.get(first.id)!.top).toBe(HEADER_HEIGHT)
    const down = verticalNeighbour(layout, at.get(first.id)!, 1)
    expect(down).toBe(layout.sections[0]!.rows[1]!.tiles[0]!.id)
    expect(verticalNeighbour(layout, at.get(first.id)!, -1)).toBeUndefined()
    const lastRow = layout.sections[0]!.rows.length - 1
    const bottom = layout.sections[0]!.rows[lastRow]!.tiles[0]!
    expect(verticalNeighbour(layout, at.get(bottom.id)!, 1)).toBeUndefined()
  })
})

describe('scroll anchor', () => {
  const asset = (i: number, day = 0) => ({ id: `a${String(i)}`, createdAt: new Date(2026, 10, 30 - day, 12, 0, 60 - i).getTime(), width: 400, height: 300, kind: 'image' as const })
  it('anchors on the first tile whose row reaches below the offset and reports how far it moved', () => {
    const before = layoutSections(Array.from({ length: 30 }, (_, i) => asset(i)), 1000, 200, GAP)
    const y = before.sections[0]!.top + HEADER_HEIGHT + before.sections[0]!.rows[3]!.top + 5
    const anchor = anchorAt(before, y)
    expect(anchor?.id).toBe(before.sections[0]!.rows[3]!.tiles[0]!.id)
    // one new item at the top re-justifies; the anchor tile moves, and the shift is exactly its movement
    const after = layoutSections([asset(99), ...Array.from({ length: 30 }, (_, i) => asset(i))], 1000, 200, GAP)
    const shift = anchorShift(anchor, locate(after))
    expect(shift).toBe(locate(after).get(anchor!.id)!.top - anchor!.top)
    expect(anchorShift(anchor, locate(before))).toBe(0)
    expect(anchorShift({ id: 'gone', top: 10 }, locate(after))).toBe(0)
    expect(anchorShift(undefined, locate(after))).toBe(0)
  })
  it('has no anchor past the end', () => {
    expect(anchorAt(layoutSections([], 1000, 200, GAP), 10)).toBeUndefined()
  })
})

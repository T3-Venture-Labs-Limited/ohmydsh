// Pure layout of the Gallery grid: day grouping, justified rows (Flickr-style: every row is stretched to the container width, the last row of
// a day keeps the target height), and the virtualisation window. No React, no DOM: everything is arithmetic on aspect ratios.
import type { AssetRecord } from '../workbench/types.js'

export const GAP = 4
export const HEADER_HEIGHT = 44
export const SECTION_PAD = 10

/* ---------------------------------- aspect ratio ---------------------------------- */

const clampAr = (ar: number): number => Math.min(4, Math.max(0.25, ar))
/** width / height of an asset (unknown size: square for images, 16:9 for videos), clamped so one panorama cannot make a degenerate row. */
export function aspectOf(asset: Pick<AssetRecord, 'width' | 'height' | 'kind'>): number {
  if (asset.width !== undefined && asset.height !== undefined && asset.width > 0 && asset.height > 0) return clampAr(asset.width / asset.height)
  return asset.kind === 'video' ? 16 / 9 : 1
}

/* ---------------------------------- justified rows ---------------------------------- */

export interface JustRow { start: number; end: number; height: number; widths: number[]; stretched: boolean }

/**
 * Pack aspect ratios into rows. A row closes when its natural width at `target` height reaches `width`; it then scales so the tiles fill the
 * width exactly (picking whichever of "with" or "without" the overshooting tile ends closer to `target`). The final row is never
 * stretched: it keeps `target` height and its natural widths (scaled down only if it would not fit).
 */
export function justifyRows(ars: readonly number[], width: number, target: number, gap = GAP): JustRow[] {
  const rows: JustRow[] = []
  if (width <= 0 || target <= 0) return rows
  const n = ars.length
  const make = (start: number, end: number, height: number, stretched: boolean): JustRow => {
    const count = end - start
    const room = width - gap * (count - 1)
    const widths: number[] = []
    let used = 0
    for (let i = start; i < end; i += 1) {
      const w = i === end - 1 && stretched ? room - used : Math.floor(ars[i]! * height)
      widths.push(Math.max(1, w)); used += w
    }
    return { start, end, height: Math.max(1, Math.round(height)), widths, stretched }
  }
  let i = 0
  while (i < n) {
    let sum = 0
    let j = i
    let closed = false
    while (j < n) {
      const withSum = sum + ars[j]!
      const count = j - i + 1
      const hWith = (width - gap * (count - 1)) / withSum
      if (hWith <= target) {
        if (count > 1) {
          const hWithout = (width - gap * (count - 2)) / sum
          if (Math.abs(hWithout - target) < Math.abs(hWith - target)) { rows.push(make(i, j, hWithout, true)); i = j; closed = true; break }
        }
        rows.push(make(i, j + 1, hWith, true)); i = j + 1; closed = true
        break
      }
      sum = withSum; j += 1
    }
    if (!closed) {
      // Ran out of tiles before the row was full: the last row keeps the target height.
      rows.push(make(i, n, target, false))
      break
    }
  }
  return rows
}

/* ---------------------------------- days ---------------------------------- */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

/** Local calendar day of a timestamp, `YYYY-MM-DD` (grouping key). */
export function dayKey(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "Today", "Yesterday", "Mon 24 Nov" (the year is added for another year than `now`'s). */
export function dayLabel(key: string, now: number = Date.now(), labels: { today: string; yesterday: string } = { today: 'Today', yesterday: 'Yesterday' }): string {
  if (key === dayKey(now)) return labels.today
  const [y, m, d] = key.split('-').map(Number) as [number, number, number]
  const date = new Date(y, m - 1, d)
  const noon = new Date(now); noon.setHours(12, 0, 0, 0)
  noon.setDate(noon.getDate() - 1)
  if (key === dayKey(noon.getTime())) return labels.yesterday
  const base = `${DAYS[date.getDay()]!} ${String(d)} ${MONTHS[m - 1]!}`
  return y === new Date(now).getFullYear() ? base : `${base} ${String(y)}`
}

/* ---------------------------------- sections ---------------------------------- */

export interface Placed { index: number; id: string; x: number; w: number }
export interface PlacedRow { top: number; height: number; tiles: Placed[] }
export interface Section {
  key: string
  /** Index of its first tile in the asset list, and how many tiles it holds. */
  start: number
  count: number
  /** Top of the section (header included) and its full height. */
  top: number
  height: number
  rows: PlacedRow[]
  /** Height of the rows block (what sits under the header). */
  rowsHeight: number
}
export interface GridLayout { sections: Section[]; height: number; width: number; target: number }

/** Group `assets` (already in display order) by local day, then justify each day's tiles. */
export function layoutSections(assets: readonly Pick<AssetRecord, 'id' | 'createdAt' | 'width' | 'height' | 'kind'>[], width: number, target: number, gap = GAP): GridLayout {
  const sections: Section[] = []
  let top = 0
  let i = 0
  while (i < assets.length) {
    const key = dayKey(assets[i]!.createdAt)
    let end = i + 1
    while (end < assets.length && dayKey(assets[end]!.createdAt) === key) end += 1
    const ars: number[] = []
    for (let k = i; k < end; k += 1) ars.push(aspectOf(assets[k]!))
    const justified = justifyRows(ars, width, target, gap)
    const rows: PlacedRow[] = []
    let rowTop = 0
    for (const row of justified) {
      const tiles: Placed[] = []
      let x = 0
      for (let k = row.start; k < row.end; k += 1) {
        const w = row.widths[k - row.start]!
        tiles.push({ index: i + k, id: assets[i + k]!.id, x, w })
        x += w + gap
      }
      rows.push({ top: rowTop, height: row.height, tiles })
      rowTop += row.height + gap
    }
    const rowsHeight = Math.max(0, rowTop - gap)
    const height = HEADER_HEIGHT + rowsHeight + SECTION_PAD
    sections.push({ key, start: i, count: end - i, top, height, rows, rowsHeight })
    top += height
    i = end
  }
  return { sections, height: top, width, target }
}

/* ---------------------------------- virtualisation ---------------------------------- */

/** Index of the last element with `at(index) <= value` (binary search over a sorted-ascending accessor), or -1. */
function lastAtOrBefore(length: number, at: (index: number) => number, value: number): number {
  let lo = 0
  let hi = length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (at(mid) <= value) { found = mid; lo = mid + 1 } else hi = mid - 1
  }
  return found
}

export interface WindowRange { from: number; to: number }

/** Sections that intersect [scrollTop - overscan, scrollTop + viewport + overscan]. `from..to` inclusive; empty when `to < from`. */
export function visibleSections(layout: GridLayout, scrollTop: number, viewport: number, overscan = 600): WindowRange {
  const { sections } = layout
  if (sections.length === 0) return { from: 0, to: -1 }
  const lo = scrollTop - overscan
  const hi = scrollTop + viewport + overscan
  let from = lastAtOrBefore(sections.length, (k) => sections[k]!.top, lo)
  if (from < 0) from = 0
  if (sections[from]!.top + sections[from]!.height < lo && from < sections.length - 1) from += 1
  const to = Math.max(from, lastAtOrBefore(sections.length, (k) => sections[k]!.top, hi))
  return { from, to }
}

/** Rows of one section that intersect the window (`scrollTop` relative to the section's rows block). */
export function visibleRows(section: Section, relTop: number, viewport: number, overscan = 600): WindowRange {
  const { rows } = section
  if (rows.length === 0) return { from: 0, to: -1 }
  const lo = relTop - overscan
  const hi = relTop + viewport + overscan
  let from = lastAtOrBefore(rows.length, (k) => rows[k]!.top, lo)
  if (from < 0) from = 0
  if (rows[from]!.top + rows[from]!.height < lo && from < rows.length - 1) from += 1
  const to = Math.max(from, lastAtOrBefore(rows.length, (k) => rows[k]!.top, hi))
  return { from, to }
}

/** Total number of tile slots a window renders (for tests and for a sanity cap). */
export function renderedTileCount(layout: GridLayout, scrollTop: number, viewport: number, overscan = 600): number {
  const range = visibleSections(layout, scrollTop, viewport, overscan)
  let count = 0
  for (let s = range.from; s <= range.to; s += 1) {
    const section = layout.sections[s]!
    const r = visibleRows(section, scrollTop - section.top - HEADER_HEIGHT, viewport, overscan)
    for (let k = r.from; k <= r.to; k += 1) count += section.rows[k]!.tiles.length
  }
  return count
}

/* ---------------------------------- geometry of one tile ---------------------------------- */

/** The tile that sits at (or just under) the scroller offset `y`: its id and absolute top. The scroll anchor of the grid. */
export function anchorAt(layout: GridLayout, y: number): { id: string; top: number } | undefined {
  for (const section of layout.sections) {
    if (section.top + section.height <= y) continue
    for (const row of section.rows) {
      const top = section.top + HEADER_HEIGHT + row.top
      if (top + row.height > y) { const tile = row.tiles[0]; return tile === undefined ? undefined : { id: tile.id, top } }
    }
  }
  return undefined
}

/** How far the scroller must move so the anchor stays where the user saw it after the layout changed (0 when it is gone or unmoved). */
export function anchorShift(anchor: { id: string; top: number } | undefined, located: ReadonlyMap<string, { top: number }>): number {
  if (anchor === undefined) return 0
  const now = located.get(anchor.id)
  return now === undefined ? 0 : now.top - anchor.top
}

export interface Located { section: number; row: number; slot: number; x: number; w: number; top: number; height: number }

/** Where a tile sits (absolute top in the scroller). Built once per layout; O(n). */
export function locate(layout: GridLayout): Map<string, Located> {
  const map = new Map<string, Located>()
  layout.sections.forEach((section, s) => {
    section.rows.forEach((row, r) => {
      row.tiles.forEach((tile, slot) => {
        map.set(tile.id, { section: s, row: r, slot, x: tile.x, w: tile.w, top: section.top + HEADER_HEIGHT + row.top, height: row.height })
      })
    })
  })
  return map
}

/** Row above/below a located tile, picking the tile whose centre is nearest horizontally. Undefined at the ends. */
export function verticalNeighbour(layout: GridLayout, at: Located, step: 1 | -1): string | undefined {
  let s = at.section
  let r = at.row + step
  while (true) {
    const section = layout.sections[s]
    if (section === undefined) return undefined
    if (r < 0) { s -= 1; if (s < 0) return undefined; r = layout.sections[s]!.rows.length - 1; continue }
    if (r >= section.rows.length) { s += 1; if (s >= layout.sections.length) return undefined; r = 0; continue }
    break
  }
  const row = layout.sections[s]!.rows[r]!
  const centre = at.x + at.w / 2
  let best = row.tiles[0]!
  let distance = Infinity
  for (const tile of row.tiles) {
    const d = Math.abs(tile.x + tile.w / 2 - centre)
    if (d < distance) { distance = d; best = tile }
  }
  return best.id
}

/** A deterministic set of aspect ratios for the loading skeleton (it goes through the same justification as real tiles). */
export const SKELETON_ARS: readonly number[] = [1.5, 1, 1.33, 0.75, 1.78, 1, 1.5, 0.67, 1.33, 1.78, 1, 1.5, 1.33, 0.8, 1.6, 1, 1.78, 1.2]

// Pure model behind Combobox: ranked filtering, grouping, row geometry for virtualisation. No DOM, easy to test.
import { norm } from './dom.ts'

export interface ComboboxOption {
  /** Stable value returned through `onChange`. */
  value: string
  /** Text shown, filtered and used by assistive technology. */
  label: string
  /** Section heading this option sits under; options keep first-seen group order. */
  group?: string
  /** Extra words the search also matches (provider id, aliases). */
  keywords?: string
  disabled?: boolean
}

/** Lower is better; `Infinity` means no match. Prefix, then word start, then substring, then ordered subsequence. */
export function matchScore(text: string, query: string): number {
  const q = norm(query)
  if (q === '') return 0
  const t = norm(text)
  if (t.startsWith(q)) return 0
  if (t.split(/[\s\-_./:]+/).some((word) => word.startsWith(q))) return 1
  if (t.includes(q)) return 2
  let at = 0
  for (const char of q) {
    at = t.indexOf(char, at)
    if (at === -1) return Number.POSITIVE_INFINITY
    at += 1
  }
  return 3
}

/** Keep matching options, ranked within each group (prefix first) while groups keep their order. Empty query keeps everything. */
export function filterOptions<T extends ComboboxOption>(options: readonly T[], query: string): T[] {
  if (norm(query) === '') return [...options]
  const scored = options
    .map((option, index) => ({ option, index, score: Math.min(matchScore(option.label, query), matchScore(option.keywords ?? '', query) + 0.5) }))
    .filter((entry) => Number.isFinite(entry.score))
  const order = [...new Set(options.map((option) => option.group ?? ''))]
  return scored
    .sort((a, b) => order.indexOf(a.option.group ?? '') - order.indexOf(b.option.group ?? '') || a.score - b.score || a.index - b.index)
    .map((entry) => entry.option)
}

export type ComboboxRow<T extends ComboboxOption> =
  | { kind: 'group'; key: string; label: string; top: number; height: number }
  | { kind: 'option'; key: string; option: T; /** Index among options. */ index: number; top: number; height: number }

export interface RowLayout<T extends ComboboxOption> {
  rows: ComboboxRow<T>[]
  total: number
}

/** Interleave group headings with options (grouping options by first-seen group) and assign offsets. */
export function buildRows<T extends ComboboxOption>(
  options: readonly T[],
  optionHeight: (option: T) => number,
  groupHeight: number,
): RowLayout<T> {
  const groups = new Map<string, T[]>()
  for (const option of options) {
    const name = option.group ?? ''
    const list = groups.get(name)
    if (list === undefined) groups.set(name, [option])
    else list.push(option)
  }
  const rows: ComboboxRow<T>[] = []
  let top = 0
  let index = 0
  for (const [name, list] of groups) {
    if (name !== '') {
      rows.push({ kind: 'group', key: `g:${name}`, label: name, top, height: groupHeight })
      top += groupHeight
    }
    for (const option of list) {
      const height = optionHeight(option)
      rows.push({ kind: 'option', key: `o:${option.value}`, option, index, top, height })
      top += height
      index += 1
    }
  }
  return { rows, total: top }
}

/** Options in the displayed order (the order keyboard navigation walks), which grouping may differ from the filtered order. */
export function displayOrder<T extends ComboboxOption>(layout: RowLayout<T>): T[] {
  return layout.rows.flatMap((row) => (row.kind === 'option' ? [row.option] : []))
}

/** Row index range `[start, end)` intersecting the viewport plus `overscan` px on both sides. */
export function visibleRange(rows: readonly { top: number; height: number }[], scrollTop: number, viewport: number, overscan: number): [number, number] {
  const from = scrollTop - overscan
  const to = scrollTop + viewport + overscan
  let start = 0
  let lo = 0
  let hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    const row = rows[mid]
    if (row !== undefined && row.top + row.height <= from) lo = mid + 1
    else hi = mid
  }
  start = lo
  let end = start
  while (end < rows.length && (rows[end]?.top ?? Number.POSITIVE_INFINITY) < to) end += 1
  return [start, end]
}

/** New scrollTop that brings `[top, top + height]` into a viewport of `viewport` px, or the current one when already visible. */
export function scrollIntoRange(scrollTop: number, viewport: number, top: number, height: number): number {
  if (top < scrollTop) return top
  if (top + height > scrollTop + viewport) return top + height - viewport
  return scrollTop
}

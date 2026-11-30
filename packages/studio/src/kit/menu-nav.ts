// Pure keyboard-navigation helpers for menus and listboxes: arrow walk over enabled rows and typeahead.
import { norm } from './dom.ts'

export interface NavItem {
  disabled?: boolean | undefined
  /** Text the typeahead matches against. */
  text: string
}

/** Next enabled index from `from` in `step` direction (wrapping), or -1 when nothing is enabled. `from` may be -1. */
export function stepIndex(items: readonly NavItem[], from: number, step: 1 | -1, wrap = true): number {
  const count = items.length
  if (count === 0) return -1
  let index = from
  for (let n = 0; n < count; n += 1) {
    index += step
    if (index < 0 || index >= count) {
      if (!wrap) return -1
      index = (index + count) % count
    }
    if (items[index]?.disabled !== true) return index
  }
  return -1
}

export function firstEnabled(items: readonly NavItem[]): number {
  return stepIndex(items, -1, 1, false)
}

export function lastEnabled(items: readonly NavItem[]): number {
  return stepIndex(items, items.length, -1, false)
}

/**
 * Typeahead: a repeated single character cycles through rows starting with it; a longer buffer matches the
 * first row (after the current one when it already matches) that starts with the whole buffer.
 */
export function typeaheadIndex(items: readonly NavItem[], current: number, buffer: string): number {
  const query = norm(buffer)
  if (query === '') return -1
  const repeated = query.length > 1 && [...query].every((char) => char === query[0])
  const needle = repeated ? query[0] ?? query : query
  const start = repeated || needle.length === 1 ? current + 1 : current
  const count = items.length
  for (let n = 0; n < count; n += 1) {
    const index = (((start + n) % count) + count) % count
    const item = items[index]
    if (item !== undefined && item.disabled !== true && norm(item.text).startsWith(needle)) return index
  }
  return -1
}

/** Typeahead buffer with a reset delay; `push` returns the buffer to match. */
export function createTypeahead(resetMs = 600): { push: (char: string) => string; reset: () => void } {
  let buffer = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  return {
    push(char) {
      buffer += char
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(() => { buffer = ''; timer = undefined }, resetMs)
      return buffer
    },
    reset() {
      buffer = ''
      if (timer !== undefined) clearTimeout(timer)
      timer = undefined
    },
  }
}

/** A printable single character with no command modifier: what typeahead listens for. */
export function isTypeaheadKey(event: { key: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean }): boolean {
  return event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.altKey && !event.metaKey
}

/** `index` if enabled, else the closest enabled row (searching backwards first, then forwards), or -1. */
export function nearestEnabled(items: readonly NavItem[], index: number): number {
  for (let d = 0; d < items.length; d += 1) {
    if (items[index - d] !== undefined && items[index - d]?.disabled !== true) return index - d
    if (items[index + d] !== undefined && items[index + d]?.disabled !== true) return index + d
  }
  return -1
}

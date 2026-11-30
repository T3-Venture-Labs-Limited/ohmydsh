// Arrow-key walking over a grid of buttons (aspect ratios, picker thumbnails): focus moves, Home/End jump, nothing wraps off the ends.
import type { KeyboardEvent } from 'react'

export function gridKeyDown(event: KeyboardEvent<HTMLElement>, columns: number): void {
  const root = event.currentTarget
  const items = [...root.querySelectorAll<HTMLElement>('[data-nav]:not(:disabled)')]
  const at = items.indexOf(document.activeElement as HTMLElement)
  if (items.length === 0 || event.altKey || event.ctrlKey || event.metaKey) return
  let next = -1
  switch (event.key) {
    case 'ArrowRight': next = at < 0 ? 0 : Math.min(items.length - 1, at + 1); break
    case 'ArrowLeft': next = at < 0 ? 0 : Math.max(0, at - 1); break
    case 'ArrowDown': next = at < 0 ? 0 : Math.min(items.length - 1, at + columns); break
    case 'ArrowUp': next = at < 0 ? 0 : Math.max(0, at - columns); break
    case 'Home': next = 0; break
    case 'End': next = items.length - 1; break
    default: return
  }
  event.preventDefault()
  items[next]?.focus()
}

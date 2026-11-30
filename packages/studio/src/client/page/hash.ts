// The panel's own deep link: DSH has no URL for panels, so Studio owns `#dsh-studio=<mode>` (same idea as dsh-hud's `#dsh-hud-session=`).
import { isMode, type Mode } from './studio-store.js'

export const HASH_KEY = '#dsh-studio='

export function parseModeHash(hash: string): Mode | undefined {
  if (!hash.startsWith(HASH_KEY)) return undefined
  const value = decodeURIComponent(hash.slice(HASH_KEY.length))
  return isMode(value) ? value : undefined
}

/** Reflect the mode in the address bar without adding a history entry. Best effort: sandboxed frames may forbid it. */
export function writeModeHash(mode: Mode): void {
  try {
    if (typeof history === 'undefined' || typeof location === 'undefined') return
    history.replaceState(history.state, '', `${location.pathname}${location.search}${HASH_KEY}${mode}`)
  } catch { /* ignore */ }
}

/** Remove our fragment (on leaving the panel) so a reload does not try to reopen it from a stale link. */
export function clearModeHash(): void {
  try {
    if (typeof history === 'undefined' || typeof location === 'undefined' || !location.hash.startsWith(HASH_KEY)) return
    history.replaceState(history.state, '', `${location.pathname}${location.search}`)
  } catch { /* ignore */ }
}

// Small DOM helpers shared by the kit's overlay and input primitives.
import type { MutableRefObject, Ref, RefObject } from 'react'

const tabbable = [
  'a[href]', 'button:not(:disabled)', 'input:not(:disabled):not([type="hidden"])', 'select:not(:disabled)', 'textarea:not(:disabled)',
  '[contenteditable="true"]', '[tabindex]:not([tabindex="-1"])',
].join(',')

/** Elements Tab can reach inside `root`, in DOM order, skipping hidden and inert subtrees. */
export function tabbables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(tabbable)]
    .filter((el) => el.tabIndex >= 0 && el.closest('[inert], [hidden], [aria-hidden="true"]') === null)
    // Some selector engines (jsdom's) return matches grouped by selector part, not in document order.
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
}

/** Assign one node to several refs (callback or object). */
export function setRef<T>(ref: Ref<T> | undefined, node: T | null): void {
  if (typeof ref === 'function') ref(node)
  else if (ref != null) (ref as MutableRefObject<T | null>).current = node
}

/** Anchor accepted by overlay primitives: a ref, an element, or nothing yet. */
export type AnchorLike = RefObject<HTMLElement | null> | HTMLElement | null | undefined

export function resolveAnchor(anchor: AnchorLike): HTMLElement | null {
  if (anchor == null) return null
  return anchor instanceof HTMLElement ? anchor : anchor.current
}

/**
 * Whether motion should be skipped. Environments without `matchMedia` (jsdom, SSR) count as reduced: no animation
 * means nothing to wait for before unmounting.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Collapse to a single string for typeahead and filtering: lower-case, trimmed. */
export function norm(text: string): string {
  return text.trim().toLocaleLowerCase()
}

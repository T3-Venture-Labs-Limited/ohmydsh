// Popover: an anchored, portaled floating card. Placement flips and shifts inside the viewport (popover-placement.ts),
// Escape and outside press close it, focus returns to where it came from, and the anchor gets its aria wiring.
// Behaviour adapted from the DSH schedule package's TaskMenu/PickerPopover (Escape/outside dismissal, portal events not
// re-firing owner handlers, focus return) and the primitives' modal layer (layer stack, Tab trap), MIT, see NOTICE.
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, FocusEvent, KeyboardEvent, ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { cx } from './cx.ts'
import { prefersReducedMotion, resolveAnchor, tabbables } from './dom.ts'
import type { AnchorLike } from './dom.ts'
import { placePopover } from './popover-placement.ts'
import type { PopoverAlign, PopoverSide } from './popover-placement.ts'
import { useKitStyles } from './styles.ts'

export type { PopoverAlign, PopoverSide } from './popover-placement.ts'
export { placePopover } from './popover-placement.ts'
export type { AnchorLike } from './dom.ts'

/** Why a popover asked to close. */
export type PopoverCloseReason = 'escape' | 'outside' | 'focus-out' | 'detached'
export type PopoverRole = 'dialog' | 'menu' | 'listbox' | 'group'

export interface PopoverProps {
  open: boolean
  /** Called with `false` and a reason when the popover wants to close; the owner decides (controlled). */
  onOpenChange: (open: boolean, reason: PopoverCloseReason) => void
  /** Element the card is placed against; also counts as "inside" for outside-press and focus-out checks. */
  anchor: AnchorLike
  children?: ReactNode
  /** Preferred side (default `bottom`); flips to the opposite side when there is no room. */
  side?: PopoverSide
  /** Alignment along the anchor edge (default `start`). */
  align?: PopoverAlign
  /** Distance to the anchor in px (default 8). */
  gap?: number
  /** Minimum distance to the viewport edges in px (default 12). */
  margin?: number
  /** Role of the card, mirrored onto the anchor's `aria-haspopup` (default `dialog`). */
  role?: PopoverRole
  /** Accessible name. Give this or `labelledBy`. */
  label?: string | undefined
  labelledBy?: string | undefined
  /** Keep Tab inside the card (default false: Tab out of it closes it). */
  trapFocus?: boolean
  /** Where focus goes on open: the first tabbable (default), the card itself, nowhere, or a given element. */
  initialFocus?: 'first' | 'container' | 'none' | RefObject<HTMLElement | null>
  /** Return focus to where it was on open (or the anchor) when it closes (default true). */
  restoreFocus?: boolean
  closeOnOutsidePress?: boolean
  closeOnEscape?: boolean
  /** Close when focus moves to an element outside the card and the anchor (default: when not trapping). */
  closeOnFocusOut?: boolean
  /** Give the card at least the anchor's width. */
  matchAnchorWidth?: boolean
  id?: string | undefined
  className?: string | undefined
  style?: CSSProperties | undefined
  onKeyDown?: ((event: KeyboardEvent<HTMLDivElement>) => void) | undefined
}

interface Layer { el: HTMLElement; parent: Layer | null }
/** Open popovers, innermost last: only the top one owns Escape and Tab. */
const layers: Layer[] = []
/** The popover (if any) whose content renders this one, so a nested popover always stacks above its parent. */
const ParentLayer = createContext<Layer | null>(null)

function descends(layer: Layer, ancestor: Layer): boolean {
  for (let p = layer.parent; p !== null; p = p.parent) if (p === ancestor) return true
  return false
}

/** Effects run child-first, so a parent registering after its child must slot in below it. */
function register(layer: Layer): () => void {
  const below = layers.findIndex((other) => descends(other, layer))
  layers.splice(below === -1 ? layers.length : below, 0, layer)
  return () => { layers.splice(layers.indexOf(layer), 1) }
}
const EXIT_MS = 140
const ARIA_POPUP: Record<PopoverRole, string | undefined> = { dialog: 'dialog', menu: 'menu', listbox: 'listbox', group: undefined }

/** Keep the card mounted for the exit animation, then drop it. Environments without animation unmount at once. */
function usePresence(open: boolean): { present: boolean; state: 'open' | 'closed' } {
  const [present, setPresent] = useState(open)
  if (open && !present) setPresent(true)
  const animate = !prefersReducedMotion()
  useEffect(() => {
    if (open || !present) return
    if (!animate) { setPresent(false); return }
    const timer = setTimeout(() => setPresent(false), EXIT_MS)
    return () => clearTimeout(timer)
  }, [open, present, animate])
  return { present: open || (present && animate), state: open ? 'open' : 'closed' }
}

function readPx(name: string): number {
  const value = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name))
  return Number.isFinite(value) ? value : 0
}

export function Popover({
  open, onOpenChange, anchor, children, side = 'bottom', align = 'start', gap = 8, margin = 12, role = 'dialog', label, labelledBy,
  trapFocus = false, initialFocus = 'first', restoreFocus = true, closeOnOutsidePress = true, closeOnEscape = true,
  closeOnFocusOut, matchAnchorWidth = false, id: idProp, className, style, onKeyDown,
}: PopoverProps) {
  useKitStyles()
  const autoId = useId()
  const id = idProp ?? `dk-pop-${autoId.replaceAll(':', '')}`
  const { present, state } = usePresence(open)
  const card = useRef<HTMLDivElement | null>(null)
  const parent = useContext(ParentLayer)
  const layer = useRef<Layer>({ el: null as unknown as HTMLElement, parent }).current
  layer.parent = parent
  const latest = useRef({ onOpenChange, anchor, side, align, gap, margin, matchAnchorWidth })
  latest.current = { onOpenChange, anchor, side, align, gap, margin, matchAnchorWidth }
  const close = useCallback((reason: PopoverCloseReason) => latest.current.onOpenChange(false, reason), [])
  /** Where the anchor was when the card was last placed ("left|top|width|height"); the watcher re-places when it changes. */
  const placedAt = useRef('')
  const focusOut = closeOnFocusOut ?? !trapFocus

  // Remember where focus was when this open started, before the card's own autofocus moves it.
  const previousFocus = useRef<Element | null>(null)
  const wasOpen = useRef(false)
  if (open && !wasOpen.current) { wasOpen.current = true; previousFocus.current = typeof document === 'undefined' ? null : document.activeElement }
  if (!open) wasOpen.current = false

  const place = useCallback(() => {
    const el = card.current
    const trigger = resolveAnchor(latest.current.anchor)
    if (el === null || trigger === null) return
    if (!trigger.isConnected) { close('detached'); return }
    const rect = trigger.getBoundingClientRect()
    placedAt.current = `${rect.left}|${rect.top}|${rect.width}|${rect.height}`
    const { side: want, align: how, gap: space, margin: edge, matchAnchorWidth: match } = latest.current
    el.style.maxHeight = 'none'
    el.style.maxWidth = ''
    el.style.minWidth = match ? `${rect.width}px` : ''
    const p = placePopover({
      anchor: rect, width: el.offsetWidth, height: el.offsetHeight, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight,
      side: want, align: how, gap: space, margin: edge, marginTop: readPx('--dsh-frame-overlay-top'),
      rtl: getComputedStyle(trigger).direction === 'rtl',
    })
    el.style.left = `${p.left}px`
    el.style.top = `${p.top}px`
    el.style.maxHeight = `${p.maxHeight}px`
    el.style.maxWidth = `${p.maxWidth}px`
    el.dataset.side = p.side
    el.dataset.flipped = String(p.flipped)
    el.style.visibility = 'visible'
  }, [close])

  // Measure and place before paint, then follow resizes of the card and the anchor, window resize and any scrolling.
  useLayoutEffect(() => {
    const el = card.current
    if (!present || el === null) return
    place()
    let frame = 0
    const schedule = (): void => {
      if (frame !== 0) return
      frame = requestAnimationFrame(() => { frame = 0; place() })
    }
    const onScroll = (event: Event): void => {
      if (event.target instanceof Node && el.contains(event.target)) return
      schedule()
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    observer?.observe(el)
    const trigger = resolveAnchor(latest.current.anchor)
    if (trigger !== null) observer?.observe(trigger)
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', onScroll, true)
    // The anchor can move without resizing or scrolling (a chip sliding in a toolbar, a layout transition): no observer
    // reports that, so compare its rect once per frame while the card is open and re-place when it changed.
    let watch = 0
    const follow = (): void => {
      watch = requestAnimationFrame(follow)
      const target = resolveAnchor(latest.current.anchor)
      if (target === null || !target.isConnected) return
      const box = target.getBoundingClientRect()
      if (`${box.left}|${box.top}|${box.width}|${box.height}` !== placedAt.current) place()
    }
    watch = requestAnimationFrame(follow)
    return () => {
      cancelAnimationFrame(watch)
      if (frame !== 0) cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [present, place, side, align, gap, margin, matchAnchorWidth])

  // Layer stack membership.
  useLayoutEffect(() => {
    const el = card.current
    if (!open || el === null) return
    layer.el = el
    return register(layer)
  }, [open, present, layer])

  // Escape, Tab trap, outside press, and focus entering an iframe.
  useEffect(() => {
    const el = card.current
    if (!open || el === null) return
    const isTop = (): boolean => layers[layers.length - 1] === layer
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (!isTop() || event.isComposing) return
      if (event.key === 'Escape' && closeOnEscape && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
        // Window capture runs before the Modal's document-capture handler, so Escape closes the popover first.
        event.preventDefault()
        event.stopPropagation()
        if (!event.repeat) close('escape')
        return
      }
      if (event.key !== 'Tab' || !trapFocus || event.defaultPrevented) return
      const items = tabbables(el)
      const first = items[0] ?? el
      const last = items[items.length - 1] ?? el
      const active = document.activeElement
      const atEdge = event.shiftKey ? active === first : active === last
      if (active === el || !el.contains(active) || atEdge) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      }
    }
    const onPress = (event: Event): void => {
      const target = event.target
      if (!(target instanceof Node) || !closeOnOutsidePress) return
      if (el.contains(target) || resolveAnchor(latest.current.anchor)?.contains(target) === true) return
      // A popover opened from this one (a nested menu) sits above it in the stack: pressing there is not "outside".
      if (layers.slice(layers.indexOf(layer) + 1).some((upper) => upper.el.contains(target))) return
      close('outside')
    }
    // A press inside a cross-origin iframe never reaches this document; the focus move blurs the window instead.
    const onWindowBlur = (): void => { if (document.activeElement instanceof HTMLIFrameElement) close('outside') }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onPress, true)
    window.addEventListener('blur', onWindowBlur)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onPress, true)
      window.removeEventListener('blur', onWindowBlur)
    }
  }, [open, present, closeOnEscape, closeOnOutsidePress, trapFocus, close, layer])

  // Initial focus (children that focus themselves win), then restore on close.
  useEffect(() => {
    const el = card.current
    if (!open || el === null) return
    if (initialFocus !== 'none' && !el.contains(document.activeElement)) {
      let target: HTMLElement | null = null
      if (typeof initialFocus === 'object') target = initialFocus.current
      else if (initialFocus === 'first') target = el.querySelector<HTMLElement>('[data-autofocus]') ?? tabbables(el)[0] ?? null
      ;(target ?? el).focus({ preventScroll: true })
    }
    return () => {
      if (!restoreFocus) return
      const active = document.activeElement
      const lost = active === null || active === document.body || (card.current?.contains(active) ?? false)
      if (!lost) return
      const prev = previousFocus.current
      const back = prev instanceof HTMLElement && prev.isConnected && prev !== document.body && !(card.current?.contains(prev) ?? false)
        ? prev
        : resolveAnchor(latest.current.anchor)
      back?.focus({ preventScroll: true })
    }
  }, [open])

  // aria-haspopup / aria-expanded / aria-controls on the anchor while the card is open.
  useEffect(() => {
    const trigger = resolveAnchor(anchor)
    if (!open || trigger === null) return
    const popup = ARIA_POPUP[role]
    if (popup !== undefined) trigger.setAttribute('aria-haspopup', popup)
    trigger.setAttribute('aria-expanded', 'true')
    trigger.setAttribute('aria-controls', id)
    return () => {
      trigger.setAttribute('aria-expanded', 'false')
      if (trigger.getAttribute('aria-controls') === id) trigger.removeAttribute('aria-controls')
    }
  }, [open, anchor, role, id])

  if (!present || typeof document === 'undefined') return null
  const onBlur = (event: FocusEvent<HTMLDivElement>): void => {
    if (!open || !focusOut) return
    const next = event.relatedTarget
    if (!(next instanceof Node) || event.currentTarget.contains(next)) return
    if (resolveAnchor(anchor)?.contains(next) === true) return
    if (layers.slice(layers.indexOf(layer) + 1).some((upper) => upper.el.contains(next))) return
    close('focus-out')
  }
  return createPortal(
    <div
      ref={card}
      id={id}
      role={role}
      aria-label={label}
      aria-labelledby={labelledBy}
      tabIndex={-1}
      className={cx('dk-popover', className)}
      data-state={state}
      data-side={side}
      style={{ left: 0, top: 0, visibility: 'hidden', ...style }}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        // React bubbles portal events through the React tree: keep keys (Enter in a search box) and clicks from
        // reaching an owner such as the composer that renders this popover.
        event.stopPropagation()
      }}
      onClick={(event) => event.stopPropagation()}
      onBlur={onBlur}
    >
      <ParentLayer.Provider value={layer}>{children}</ParentLayer.Provider>
    </div>,
    document.body,
  )
}

/** Open state plus an anchor ref and a click toggle: `<button {...triggerProps}>` and `<Popover anchor={anchorRef} …>`. */
export function useDisclosure(initial = false) {
  const [open, setOpen] = useState(initial)
  const anchorRef = useRef<HTMLElement | null>(null)
  const toggle = useCallback(() => setOpen((value) => !value), [])
  const close = useCallback(() => setOpen(false), [])
  return { open, setOpen, anchorRef, toggle, close, triggerProps: { ref: anchorRef as RefObject<never>, onClick: toggle } }
}

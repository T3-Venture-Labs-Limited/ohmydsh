// Minimal popover for the top bar (anchored under its trigger, closes on outside press / Escape, Arrow keys walk its items).
// Local on purpose: the shared kit Popover (sv2-kit) replaces it when it lands; callers only use <Popover open onClose anchorRef>.
import { useEffect, useRef, type ReactNode, type RefObject } from 'react'

export interface PopoverProps {
  open: boolean
  onClose: (returnFocus: boolean) => void
  /** The trigger: presses on it do not count as "outside", and focus returns to it on Escape. */
  anchorRef: RefObject<HTMLElement | null>
  label: string
  className: string
  children: ReactNode
}

const ITEMS = 'button:not(:disabled), [role="menuitem"], [role="option"], a[href]'

export function Popover({ open, onClose, anchorRef, label, className, children }: PopoverProps) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent): void => {
      const target = event.target as Node | null
      if (target === null || panel.current?.contains(target) === true || anchorRef.current?.contains(target) === true) return
      close.current(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') { event.stopPropagation(); close.current(true) }
    }
    document.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('keydown', onKey, true)
    // Keyboard users who opened it get the current/first item focused; pointer users keep their focus on the trigger.
    const trigger = anchorRef.current
    if (trigger !== null && document.activeElement === trigger && trigger.matches(':focus-visible')) {
      const first = panel.current?.querySelector<HTMLElement>('[aria-current="true"]') ?? panel.current?.querySelector<HTMLElement>(ITEMS)
      first?.focus()
    }
    return () => { document.removeEventListener('pointerdown', onPointer, true); document.removeEventListener('keydown', onKey, true) }
  }, [open, anchorRef])

  if (!open) return null
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
    const items = [...(panel.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])]
    if (items.length === 0) return
    event.preventDefault()
    const at = items.indexOf(document.activeElement as HTMLElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : event.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length
    items[next]?.focus()
  }
  return (
    <div ref={panel} className={className} role="dialog" aria-label={label} data-studio-popover="" onKeyDown={onKeyDown}>
      {children}
    </div>
  )
}

// Shared trigger wiring for Menu, Combobox and ChipSelect: clones the caller's trigger element to merge its ref,
// toggle on click, and open from the keyboard with the arrow keys (the popover itself adds aria-haspopup/expanded/controls).
import { cloneElement, useCallback, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, ReactElement, Ref } from 'react'
import { setRef } from './dom.ts'

/** How the popup was opened: by pointer, or from the keyboard onto its first/last row. */
export type OpenIntent = 'pointer' | 'first' | 'last'

interface TriggerProps {
  ref?: Ref<HTMLElement> | undefined
  onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  onKeyDown?: ((event: KeyboardEvent<HTMLElement>) => void) | undefined
}

export function usePopupTrigger(open: boolean, setOpen: (open: boolean) => void) {
  const anchorRef = useRef<HTMLElement | null>(null)
  const [intent, setIntent] = useState<OpenIntent>('pointer')
  const openWith = useCallback((how: OpenIntent) => { setIntent(how); setOpen(true) }, [setOpen])

  const bind = (child: ReactElement<TriggerProps>): ReactElement<TriggerProps> => {
    const own = (child as ReactElement<TriggerProps> & { ref?: Ref<HTMLElement> }).ref
    return cloneElement(child, {
      ref: (node: HTMLElement | null) => { anchorRef.current = node; setRef(own, node) },
      onClick: (event) => {
        child.props.onClick?.(event)
        if (event.defaultPrevented) return
        // A click with no pointer behind it (Enter/Space on a button) opens onto the first row.
        if (open) setOpen(false)
        else openWith(event.detail === 0 ? 'first' : 'pointer')
      },
      onKeyDown: (event) => {
        child.props.onKeyDown?.(event)
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          if (!open) openWith(event.key === 'ArrowDown' ? 'first' : 'last')
        }
      },
    })
  }
  return { anchorRef, intent, bind, openWith }
}

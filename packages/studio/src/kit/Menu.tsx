// Menu: a trigger plus a popover of rows (items, checkable items, sections, separators) with the WAI-ARIA menu keyboard
// model: arrows walk enabled rows (wrapping), Home/End jump, typeahead jumps by label, Enter/Space activate, Tab and
// Escape close and return focus. Behaviour adapted from the DSH schedule TaskMenu (MIT, see NOTICE).
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactElement, ReactNode } from 'react'
import { cx } from './cx.ts'
import { IconCheck } from './icons.tsx'
import { Popover } from './Popover.tsx'
import type { PopoverAlign, PopoverSide } from './Popover.tsx'
import type { AnchorLike } from './dom.ts'
import { createTypeahead, firstEnabled, isTypeaheadKey, lastEnabled, stepIndex, typeaheadIndex } from './menu-nav.ts'
import { usePopupTrigger } from './trigger.tsx'
import type { OpenIntent } from './trigger.tsx'
import { useControllable } from './use-controllable.ts'

export interface MenuItemSpec {
  id: string
  label: ReactNode
  /** Plain text for typeahead; defaults to `label` when it is a string. */
  textValue?: string
  icon?: ReactNode
  /** Second line under the label. */
  description?: ReactNode
  /** Trailing hint such as a key binding. */
  shortcut?: ReactNode
  disabled?: boolean
  danger?: boolean
  /** `checkbox` and `radio` rows show a trailing check while `checked`; the owner holds the state. */
  kind?: 'item' | 'checkbox' | 'radio'
  checked?: boolean
  /** Keep the menu open after this row is activated (default: checkboxes stay open, everything else closes). */
  keepOpen?: boolean
}
export interface MenuSeparator { type: 'separator'; id: string }
/** Small uppercase heading row, not part of the keyboard walk. */
export interface MenuLabel { type: 'label'; id: string; text: string }
/** A labelled group of rows (`role="group"`). */
export interface MenuSection { type: 'section'; id: string; label: string; items: readonly MenuItemSpec[] }
export type MenuEntry = MenuItemSpec | MenuSeparator | MenuLabel | MenuSection

function isSeparator(entry: MenuEntry): entry is MenuSeparator { return 'type' in entry && entry.type === 'separator' }
function isLabel(entry: MenuEntry): entry is MenuLabel { return 'type' in entry && entry.type === 'label' }
function isSection(entry: MenuEntry): entry is MenuSection { return 'type' in entry && entry.type === 'section' }

/** Rows in walk order, sections flattened. */
export function flattenMenu(entries: readonly MenuEntry[]): MenuItemSpec[] {
  return entries.flatMap((entry) => (isSeparator(entry) || isLabel(entry) ? [] : isSection(entry) ? [...entry.items] : [entry]))
}

const itemRole = { item: 'menuitem', checkbox: 'menuitemcheckbox', radio: 'menuitemradio' } as const

function textOf(item: MenuItemSpec): string {
  return item.textValue ?? (typeof item.label === 'string' ? item.label : '')
}

export interface MenuListProps {
  items: readonly MenuEntry[]
  onSelect: (id: string, item: MenuItemSpec) => void
  /** Tab asks the owner to close; selection closing is the owner's call in `onSelect`. */
  onRequestClose: () => void
  intent?: OpenIntent
  className?: string | undefined
}

/** The rows and keyboard model of a menu, for use inside any `Popover role="menu"`. */
export function MenuList({ items, onSelect, onRequestClose, intent = 'pointer', className }: MenuListProps) {
  const root = useRef<HTMLDivElement>(null)
  const flat = useMemo(() => flattenMenu(items), [items])
  const nav = useMemo(() => flat.map((item) => ({ disabled: item.disabled, text: textOf(item) })), [flat])
  const typeahead = useRef(createTypeahead()).current
  const [active, setActive] = useState(() => {
    const checked = flat.findIndex((item) => item.checked === true && item.disabled !== true)
    return checked >= 0 ? checked : intent === 'last' ? lastEnabled(nav) : firstEnabled(nav)
  })

  const rows = (): HTMLButtonElement[] => [...(root.current?.querySelectorAll<HTMLButtonElement>('[data-menu-row]') ?? [])]
  const focusRow = (index: number): void => {
    if (index < 0) return
    setActive(index)
    rows()[index]?.focus({ preventScroll: false })
  }

  // Keyboard opens land on a row; pointer opens leave focus on the list so the first arrow key enters it.
  useEffect(() => {
    if (intent === 'pointer') root.current?.focus({ preventScroll: true })
    else focusRow(intent === 'last' ? lastEnabled(nav) : active)
    return typeahead.reset
  }, [])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    const current = rows().indexOf(document.activeElement as HTMLButtonElement)
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); focusRow(stepIndex(nav, current, 1)); return
      case 'ArrowUp': event.preventDefault(); focusRow(stepIndex(nav, current < 0 ? nav.length : current, -1)); return
      case 'Home': event.preventDefault(); focusRow(firstEnabled(nav)); return
      case 'End': event.preventDefault(); focusRow(lastEnabled(nav)); return
      case 'Tab': event.preventDefault(); onRequestClose(); return
      default:
    }
    if (isTypeaheadKey(event)) {
      const hit = typeaheadIndex(nav, current, typeahead.push(event.key))
      if (hit >= 0) { event.preventDefault(); focusRow(hit) }
    }
  }

  let index = -1
  const row = (item: MenuItemSpec): ReactNode => {
    index += 1
    const position = index
    const kind = item.kind ?? 'item'
    return (
      <button
        key={item.id}
        type="button"
        role={itemRole[kind]}
        aria-checked={kind === 'item' ? undefined : item.checked === true}
        disabled={item.disabled}
        tabIndex={position === active ? 0 : -1}
        data-menu-row=""
        data-danger={item.danger === true ? '' : undefined}
        className="dk-menu__item"
        onClick={() => onSelect(item.id, item)}
        onFocus={() => setActive(position)}
        onPointerMove={(event) => {
          if (item.disabled !== true && document.activeElement !== event.currentTarget) event.currentTarget.focus({ preventScroll: true })
        }}
      >
        {item.icon != null && <span className="dk-menu__icon">{item.icon}</span>}
        <span className="dk-menu__main">
          <span className="dk-menu__title">{item.label}</span>
          {item.description != null && <span className="dk-menu__desc">{item.description}</span>}
        </span>
        {item.shortcut != null && <span className="dk-menu__shortcut">{item.shortcut}</span>}
        {item.checked === true && <IconCheck className="dk-menu__check" size={14} />}
      </button>
    )
  }

  return (
    <div ref={root} tabIndex={-1} className={cx('dk-menu', className)} onKeyDown={onKeyDown}>
      {items.map((entry) => {
        if (isSeparator(entry)) return <div key={entry.id} role="separator" className="dk-menu__separator" />
        if (isLabel(entry)) return <div key={entry.id} role="presentation" className="dk-menu__label">{entry.text}</div>
        if (isSection(entry)) {
          return (
            <Fragment key={entry.id}>
              <div id={`${entry.id}-label`} role="presentation" className="dk-menu__label">{entry.label}</div>
              <div role="group" aria-labelledby={`${entry.id}-label`} className="dk-menu__group">{entry.items.map(row)}</div>
            </Fragment>
          )
        }
        return row(entry)
      })}
    </div>
  )
}

export interface MenuProps {
  /** The trigger element; its ref, click and arrow keys are wired for you. Omit to use `anchor`. */
  children?: ReactElement
  /** Anchor for a menu with no trigger child (for example a context menu). */
  anchor?: AnchorLike
  items: readonly MenuEntry[]
  onSelect: (id: string, item: MenuItemSpec) => void
  /** Accessible name of the menu. */
  label: string
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  side?: PopoverSide
  align?: PopoverAlign
  gap?: number
  /** Force every row to close (`true`) or stay open (`false`); default: rows close except checkboxes and rows with `keepOpen`. */
  closeOnSelect?: boolean
  className?: string | undefined
}

export function Menu({
  children, anchor, items, onSelect, label, open: openProp, defaultOpen = false, onOpenChange, side = 'bottom', align = 'start', gap, closeOnSelect, className,
}: MenuProps) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange)
  const trigger = usePopupTrigger(open, setOpen)
  const select = (id: string, item: MenuItemSpec): void => {
    onSelect(id, item)
    const stays = closeOnSelect === undefined ? item.keepOpen === true || item.kind === 'checkbox' : !closeOnSelect
    if (!stays) setOpen(false)
  }
  return (
    <>
      {children !== undefined && trigger.bind(children as ReactElement)}
      <Popover
        open={open}
        onOpenChange={(next) => setOpen(next)}
        anchor={children !== undefined ? trigger.anchorRef : anchor}
        role="menu"
        label={label}
        side={side}
        align={align}
        {...(gap === undefined ? {} : { gap })}
        initialFocus="none"
        className={cx('dk-popover--menu', className)}
      >
        <MenuList items={items} onSelect={select} onRequestClose={() => setOpen(false)} intent={trigger.intent} />
      </Popover>
    </>
  )
}

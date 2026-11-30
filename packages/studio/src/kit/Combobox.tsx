// Combobox / searchable listbox: a search field that keeps DOM focus while arrow keys move a highlighted option
// (aria-activedescendant), grouped sections, and row virtualisation for long catalogues (~100+ rows).
// Keyboard model adapted from the DSH ModelSelect (search keeps focus, arrows cycle results, Enter accepts), MIT, see NOTICE.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactElement, ReactNode } from 'react'
import { buildRows, displayOrder, filterOptions, scrollIntoRange, visibleRange } from './combobox-core.ts'
import type { ComboboxOption, ComboboxRow } from './combobox-core.ts'
import { cx } from './cx.ts'
import { IconCheck, IconSearch } from './icons.tsx'
import { nearestEnabled, stepIndex } from './menu-nav.ts'
import { Popover } from './Popover.tsx'
import type { PopoverAlign, PopoverSide } from './Popover.tsx'
import { usePopupTrigger } from './trigger.tsx'
import { useControllable } from './use-controllable.ts'

export type { ComboboxOption } from './combobox-core.ts'
export { filterOptions, matchScore } from './combobox-core.ts'

export interface OptionState { active: boolean; selected: boolean }

export interface SearchListProps<T extends ComboboxOption> {
  options: readonly T[]
  value?: string | undefined
  onChange: (value: string, option: T) => void
  /** Accessible name of the listbox and search field. */
  label: string
  placeholder?: string
  emptyText?: string
  /** Screen-reader summary announced as the filter narrows. */
  resultsText?: (count: number) => string
  /** Hide the search field (a plain listbox). Keyboard still works from the listbox itself. */
  searchable?: boolean
  query?: string
  onQueryChange?: (query: string) => void
  /** `false` leaves filtering to the owner (async search); a function replaces the built-in ranked match. */
  filter?: false | ((option: T, query: string) => boolean)
  /** Custom row content; the default shows `label` with a trailing check on the selected row. */
  renderOption?: (option: T, state: OptionState) => ReactNode
  /** Row height in px (default 36). Rows are fixed-height so long lists can be virtualised. */
  optionHeight?: number | ((option: T) => number)
  groupHeight?: number
  /** Listbox height cap in px (default 320). */
  maxHeight?: number
  /** Rows beyond this count are virtualised (default 60). */
  virtualizeAfter?: number
  className?: string | undefined
}

const DEFAULT_OPTION_HEIGHT = 36
const DEFAULT_GROUP_HEIGHT = 28
const OVERSCAN = 160

/** Search field plus listbox; drop it inside any popover (or use {@link Combobox} for the trigger and popover). */
export function SearchList<T extends ComboboxOption>({
  options, value, onChange, label, placeholder = 'Search…', emptyText = 'No matches', resultsText = (n) => `${n} result${n === 1 ? '' : 's'}`,
  searchable = true, query: queryProp, onQueryChange, filter, renderOption, optionHeight = DEFAULT_OPTION_HEIGHT, groupHeight = DEFAULT_GROUP_HEIGHT,
  maxHeight = 320, virtualizeAfter = 60, className,
}: SearchListProps<T>) {
  const id = useId().replaceAll(':', '')
  const listId = `${id}-list`
  const [query, setQuery] = useControllable(queryProp, '', onQueryChange)
  const viewport = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [scrollTop, setScrollTop] = useState(0)

  const visible = useMemo<T[]>(() => {
    if (filter === false) return [...options]
    if (typeof filter === 'function') return query.trim() === '' ? [...options] : options.filter((option) => filter(option, query))
    return filterOptions(options, query)
  }, [options, query, filter])
  const heightOf = typeof optionHeight === 'function' ? optionHeight : () => optionHeight
  const layout = useMemo(() => buildRows(visible, heightOf, groupHeight), [visible, optionHeight, groupHeight])
  const ordered = useMemo(() => displayOrder(layout), [layout])
  const nav = useMemo(() => ordered.map((option) => ({ disabled: option.disabled, text: option.label })), [ordered])
  const virtual = layout.rows.length > virtualizeAfter

  const selectedIndex = ordered.findIndex((option) => option.value === value)
  const [active, setActive] = useState(-1)
  // Keep the highlight valid as the list narrows: previous option if it survived, else the selected one, else the first enabled.
  const activeValue = useRef<string | null>(null)
  const resolved = (() => {
    const kept = active >= 0 ? ordered.findIndex((option) => option.value === activeValue.current) : -1
    if (kept >= 0) return kept
    if (selectedIndex >= 0 && query === '') return selectedIndex
    return stepIndex(nav, -1, 1, false)
  })()
  activeValue.current = ordered[resolved]?.value ?? null

  const viewportHeight = Math.min(layout.total, maxHeight)
  const measured = (): number => viewport.current?.clientHeight || viewportHeight

  const move = (index: number): void => {
    if (index < 0) return
    setActive(index)
    activeValue.current = ordered[index]?.value ?? null
  }

  // Bring the highlighted row into view (computed in virtual mode, native in flow mode).
  useLayoutEffect(() => {
    const el = viewport.current
    const option = ordered[resolved]
    if (el === null || option === undefined) return
    if (virtual) {
      const row = layout.rows.find((r) => r.kind === 'option' && r.index === resolved)
      if (row === undefined) return
      const next = scrollIntoRange(el.scrollTop, measured(), row.top, row.height)
      if (next !== el.scrollTop) { el.scrollTop = next; setScrollTop(next) }
    } else {
      document.getElementById(`${id}-opt-${resolved}`)?.scrollIntoView?.({ block: 'nearest' })
    }
  }, [resolved, layout, virtual])

  // A new query starts at the top.
  useEffect(() => { if (viewport.current !== null) { viewport.current.scrollTop = 0; setScrollTop(0) } }, [query])

  const choose = (index: number): void => {
    const option = ordered[index]
    if (option !== undefined && option.disabled !== true) onChange(option.value, option)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); move(stepIndex(nav, resolved, 1)); return
      case 'ArrowUp': event.preventDefault(); move(stepIndex(nav, resolved < 0 ? nav.length : resolved, -1)); return
      case 'PageDown': event.preventDefault(); move(nearestEnabled(nav, Math.min(nav.length - 1, resolved + 8))); return
      case 'PageUp': event.preventDefault(); move(nearestEnabled(nav, Math.max(0, resolved - 8))); return
      case 'Enter': if (resolved >= 0) { event.preventDefault(); choose(resolved) } return
      default:
    }
    // Home/End belong to the text caret while a search field has focus; a plain listbox uses them to jump.
    if (!searchable && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault()
      move(event.key === 'Home' ? stepIndex(nav, -1, 1, false) : stepIndex(nav, nav.length, -1, false))
    }
  }

  const [from, to] = virtual ? visibleRange(layout.rows, scrollTop, measured(), OVERSCAN) : [0, layout.rows.length]
  const shown = layout.rows.slice(from, to)
  const activeRow = layout.rows.find((r) => r.kind === 'option' && r.index === resolved)
  if (virtual && activeRow !== undefined && !shown.includes(activeRow)) shown.push(activeRow)

  const optionNode = (row: Extract<ComboboxRow<T>, { kind: 'option' }>): ReactElement => {
    const { option } = row
    const selected = option.value === value
    const isActive = row.index === resolved
    return (
      <div
        key={row.key}
        id={`${id}-opt-${row.index}`}
        role="option"
        aria-selected={selected}
        aria-disabled={option.disabled === true ? true : undefined}
        aria-setsize={virtual ? ordered.length : undefined}
        aria-posinset={virtual ? row.index + 1 : undefined}
        data-active={isActive ? '' : undefined}
        data-selected={selected ? '' : undefined}
        className="dk-combo__option"
        style={virtual ? { position: 'absolute', top: row.top, height: row.height, left: 0, right: 0 } : { minHeight: row.height }}
        // Keep DOM focus in the search field while pointing.
        onMouseDown={(event) => event.preventDefault()}
        onPointerMove={() => { if (!isActive && option.disabled !== true) move(row.index) }}
        onClick={() => choose(row.index)}
      >
        {renderOption === undefined ? (
          <>
            <span className="dk-combo__label">{option.label}</span>
            {selected && <IconCheck className="dk-combo__check" size={14} />}
          </>
        ) : renderOption(option, { active: isActive, selected })}
      </div>
    )
  }
  const groupNode = (row: Extract<ComboboxRow<T>, { kind: 'group' }>): ReactElement => (
    <div
      key={row.key}
      role="presentation"
      className="dk-combo__group"
      style={virtual ? { position: 'absolute', top: row.top, height: row.height, left: 0, right: 0 } : { minHeight: row.height }}
    >
      {row.label}
    </div>
  )

  return (
    <div className={cx('dk-combo', className)}>
      {searchable && (
        <div className="dk-combo__search">
          <IconSearch className="dk-combo__search-icon" size={14} />
          <input
            ref={input}
            data-autofocus=""
            type="text"
            role="combobox"
            aria-label={label}
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={resolved >= 0 ? `${id}-opt-${resolved}` : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder={placeholder}
            value={query}
            className="dk-combo__input"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
      )}
      <div
        ref={viewport}
        id={listId}
        role="listbox"
        aria-label={label}
        tabIndex={searchable ? -1 : 0}
        aria-activedescendant={!searchable && resolved >= 0 ? `${id}-opt-${resolved}` : undefined}
        className="dk-combo__viewport"
        style={{ maxHeight }}
        onScroll={virtual ? (event) => setScrollTop(event.currentTarget.scrollTop) : undefined}
        onKeyDown={searchable ? undefined : onKeyDown}
      >
        {ordered.length === 0 ? (
          <div role="presentation" className="dk-combo__empty">{emptyText}</div>
        ) : (
          <div className="dk-combo__rows" style={virtual ? { position: 'relative', height: layout.total } : undefined}>
            {shown.map((row) => (row.kind === 'group' ? groupNode(row) : optionNode(row)))}
          </div>
        )}
      </div>
      <div className="dk-visually-hidden" role="status" aria-live="polite">{query.trim() === '' ? '' : resultsText(ordered.length)}</div>
    </div>
  )
}

export interface ComboboxProps<T extends ComboboxOption> extends Omit<SearchListProps<T>, 'onChange' | 'className'> {
  onChange: (value: string, option: T) => void
  /** The trigger element; its ref, click and arrow keys are wired for you. */
  children: ReactElement
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  side?: PopoverSide
  align?: PopoverAlign
  gap?: number
  /** Card width in px or any CSS length (default: 320px). */
  width?: number | string
  /** Pinned under the list (a "Manage providers" link, a count). */
  footer?: ReactNode
  /** Close after choosing (default true). */
  closeOnSelect?: boolean
  className?: string | undefined
}

/** Trigger + popover + {@link SearchList}. */
export function Combobox<T extends ComboboxOption>({
  children, onChange, open: openProp, defaultOpen = false, onOpenChange, side = 'bottom', align = 'start', gap, width = 320, footer,
  closeOnSelect = true, className, ...list
}: ComboboxProps<T>) {
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange)
  const trigger = usePopupTrigger(open, setOpen)
  return (
    <>
      {trigger.bind(children)}
      <Popover
        open={open}
        onOpenChange={(next) => setOpen(next)}
        anchor={trigger.anchorRef}
        role="dialog"
        label={list.label}
        side={side}
        align={align}
        {...(gap === undefined ? {} : { gap })}
        className={cx('dk-popover--combo', className)}
        style={{ width }}
      >
        <SearchList
          {...(list as unknown as SearchListProps<T>)}
          onChange={(next, option) => {
            onChange(next, option)
            if (closeOnSelect) setOpen(false)
          }}
        />
        {footer !== undefined && <div className="dk-combo__footer">{footer}</div>}
      </Popover>
    </>
  )
}

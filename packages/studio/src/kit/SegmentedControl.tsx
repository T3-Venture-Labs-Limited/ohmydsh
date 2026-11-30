// SegmentedControl: a tablist of segments with one sliding indicator (WAI-ARIA tabs keyboard model). Segments are equal-width by
// default; `sizing="content"` lets each segment take its own width and the indicator follows the measured selected tab.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { cx } from './cx.ts'

export interface SegmentedControlOption<Value extends string> {
  value: Value
  label: string
  disabled?: boolean
  title?: string
  /** Leading 14-16px icon. */
  icon?: ReactNode
  /** Trailing count badge ("All sessions 148"); read as part of the tab's name. */
  count?: number | string
}

type WalkKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'

function isWalkKey(key: string): key is WalkKey {
  return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown' || key === 'Home' || key === 'End'
}

/** Next enabled option for a walk key: arrows wrap, Home/End jump to the first/last enabled. */
export function walk<Value extends string>(
  options: readonly SegmentedControlOption<Value>[],
  from: number,
  key: WalkKey,
): SegmentedControlOption<Value> | undefined {
  const enabled = options.filter((option) => option.disabled !== true)
  if (key === 'Home') return enabled[0]
  if (key === 'End') return enabled[enabled.length - 1]
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1
  const count = options.length
  for (let offset = 1; offset < count; offset += 1) {
    const candidate = options[(((from + step * offset) % count) + count) % count]
    if (candidate !== undefined && candidate.disabled !== true) return candidate
  }
  return undefined
}

export interface SegmentedControlProps<Value extends string> {
  /** Base id: each tab is `<id>-<value>` and controls `<id>-<value>-panel`. */
  id: string
  value: Value
  options: readonly SegmentedControlOption<Value>[]
  onChange: (next: Value) => void
  /** Accessible name of the tablist. */
  label: string
  disabled?: boolean
  className?: string | undefined
  /** `equal` (default): every segment the same width. `content`: each segment as wide as its label, icon and count. */
  sizing?: 'equal' | 'content'
}

/** Controlled segmented control; `onChange` never fires with the value already selected. */
export function SegmentedControl<Value extends string>({
  id, value, options, onChange, label, disabled = false, className, sizing = 'equal',
}: SegmentedControlProps<Value>) {
  const list = useRef<HTMLDivElement>(null)
  const selected = options.findIndex((option) => option.value === value)
  const content = sizing === 'content'
  const [box, setBox] = useState<{ x: number; w: number } | undefined>(undefined)

  // Content-sized segments are unequal, so the indicator is placed from the selected tab's measured box.
  useLayoutEffect(() => {
    const root = list.current
    if (!content || root === null) return
    const measure = (): void => {
      const tab = root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      const next = tab === null ? undefined : { x: tab.offsetLeft, w: tab.offsetWidth }
      setBox((prev) => (prev?.x === next?.x && prev?.w === next?.w ? prev : next))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    for (const tab of root.querySelectorAll('[role="tab"]')) observer.observe(tab)
    return () => { observer.disconnect() }
  }, [content, value, options])

  // Keep keyboard focus on the selected tab after a walk key changes the value.
  useEffect(() => {
    const root = list.current
    if (root === null || !root.contains(document.activeElement)) return
    root.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus()
  }, [value])

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (!isWalkKey(event.key)) return
    event.preventDefault()
    const target = walk(options, selected, event.key)
    if (target !== undefined && target.value !== value) onChange(target.value)
  }

  const indicator = {
    '--dk-segment-count': String(options.length),
    '--dk-segment-index': String(Math.max(0, selected)),
    ...(content && box !== undefined ? { '--dk-indicator-x': `${box.x}px`, '--dk-indicator-w': `${box.w}px` } : {}),
  } as CSSProperties

  return (
    <div ref={list} role="tablist" aria-label={label} className={cx('dk-segmented', content && 'dk-segmented--content', className)} style={indicator}>
      <span aria-hidden="true" className="dk-segmented__indicator" />
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            id={`${id}-${option.value}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`${id}-${option.value}-panel`}
            tabIndex={active ? 0 : -1}
            disabled={disabled || option.disabled === true}
            title={option.title}
            className="dk-segmented__tab"
            onClick={() => { if (!active) onChange(option.value) }}
            onKeyDown={onKeyDown}
          >
            {option.icon != null && <span className="dk-segmented__icon">{option.icon}</span>}
            <span className="dk-segmented__label">{option.label}</span>
            {option.count != null && <span className="dk-segmented__count">{option.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

// Stepper: "− value +" control (the video duration chip). The value is a spinbutton (ArrowUp/Down, Page keys,
// Home/End); the minus/plus buttons are for pointers and stay out of the tab order, as in the WAI-ARIA spinbutton pattern.
import type { KeyboardEvent } from 'react'
import { cx } from './cx.ts'
import { IconMinus, IconPlus } from './icons.tsx'
import { useKitStyles } from './styles.ts'
import { snap, valueForKey } from './slider-math.ts'

export interface StepperProps {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  /** Step for PageUp/PageDown (default 10 steps). */
  largeStep?: number
  /** Display text ("6 s"); also the spinbutton's aria-valuetext. */
  format?: (value: number) => string
  /** Accessible name of the group and the spinbutton ("Duration"). */
  label: string
  decrementLabel?: string
  incrementLabel?: string
  disabled?: boolean
  className?: string | undefined
}

export function Stepper({
  value, onChange, min = Number.NEGATIVE_INFINITY, max = Number.POSITIVE_INFINITY, step = 1, largeStep, format, label,
  decrementLabel = 'Decrease', incrementLabel = 'Increase', disabled = false, className,
}: StepperProps) {
  useKitStyles()
  const text = format?.(value) ?? String(value)
  const set = (next: number): void => { if (next !== value) onChange(next) }
  const bump = (direction: 1 | -1): void => set(snap(value + direction * step, min, max, step))
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey) return
    // Left/Right are not spinbutton keys; leave them to the surrounding toolbar.
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') return
    if ((event.key === 'Home' && !Number.isFinite(min)) || (event.key === 'End' && !Number.isFinite(max))) return
    const target = valueForKey(event.key, value, min, max, step, largeStep ?? step * 10)
    if (target === undefined) return
    event.preventDefault()
    set(target)
  }
  return (
    <div role="group" aria-label={label} className={cx('dk-stepper', className)}>
      <button type="button" tabIndex={-1} aria-label={decrementLabel} disabled={disabled || value <= min} className="dk-stepper__button" onClick={() => bump(-1)}>
        <IconMinus size={14} />
      </button>
      <span
        role="spinbutton"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={Number.isFinite(min) ? min : undefined}
        aria-valuemax={Number.isFinite(max) ? max : undefined}
        aria-valuetext={text}
        aria-disabled={disabled ? true : undefined}
        className="dk-stepper__value"
        onKeyDown={onKeyDown}
      >
        {text}
      </span>
      <button type="button" tabIndex={-1} aria-label={incrementLabel} disabled={disabled || value >= max} className="dk-stepper__button" onClick={() => bump(1)}>
        <IconPlus size={14} />
      </button>
    </div>
  )
}

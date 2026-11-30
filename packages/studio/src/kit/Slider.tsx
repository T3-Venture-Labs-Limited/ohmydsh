// Slider: a single-thumb range input built on role="slider" with the WAI-ARIA keyboard model (arrows step, Page keys
// take big steps, Home/End jump) and pointer dragging with pointer capture. Metrics from the Studio design (4px track, 14px thumb).
import { useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react'
import { cx } from './cx.ts'
import { useKitStyles } from './styles.ts'
import { snap, valueForKey, valueFromPointer } from './slider-math.ts'
import { useControllable } from './use-controllable.ts'

export interface SliderProps {
  value?: number
  defaultValue?: number
  onChange?: (value: number) => void
  /** Fires once when a drag ends or a key press settles (use it to commit expensive changes). */
  onChangeEnd?: (value: number) => void
  min?: number
  max?: number
  step?: number
  /** Step for PageUp/PageDown (default 10 steps). */
  largeStep?: number
  /** Accessible name. */
  label: string
  /** Human text for assistive tech ("35%"); defaults to the number. */
  valueText?: (value: number) => string
  disabled?: boolean
  id?: string
  className?: string | undefined
  style?: CSSProperties | undefined
}

export function Slider({
  value: valueProp, defaultValue, onChange, onChangeEnd, min = 0, max = 100, step = 1, largeStep, label, valueText, disabled = false, id, className, style,
}: SliderProps) {
  useKitStyles()
  const [value, setValue] = useControllable(valueProp, snap(defaultValue ?? min, min, max, step), onChange)
  const track = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const percent = max === min ? 0 : ((value - min) / (max - min)) * 100
  const big = largeStep ?? step * 10

  const fromPointer = (event: PointerEvent): number => {
    const rect = track.current?.getBoundingClientRect()
    const rtl = track.current !== null && getComputedStyle(track.current).direction === 'rtl'
    return valueFromPointer(event.clientX, rect?.left ?? 0, rect?.width ?? 0, min, max, step, rtl)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (disabled || event.altKey || event.ctrlKey || event.metaKey) return
    const next = valueForKey(event.key, value, min, max, step, big)
    if (next === undefined) return
    event.preventDefault()
    setValue(next)
    onChangeEnd?.(next)
  }

  return (
    <div
      id={id}
      className={cx('dk-slider', className)}
      style={style}
      data-disabled={disabled ? '' : undefined}
      data-dragging={dragging ? '' : undefined}
      onPointerDown={(event) => {
        if (disabled || event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture?.(event.pointerId)
        thumb.current?.focus({ preventScroll: true })
        setDragging(true)
        setValue(fromPointer(event))
      }}
      onPointerMove={(event) => { if (dragging) setValue(fromPointer(event)) }}
      onPointerUp={(event) => {
        if (!dragging) return
        setDragging(false)
        event.currentTarget.releasePointerCapture?.(event.pointerId)
        onChangeEnd?.(fromPointer(event))
      }}
      onPointerCancel={() => setDragging(false)}
    >
      <div ref={track} className="dk-slider__track">
        <span className="dk-slider__fill" style={{ width: `${percent}%` }} />
      </div>
      <div
        ref={thumb}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText?.(value)}
        aria-orientation="horizontal"
        aria-disabled={disabled ? true : undefined}
        className="dk-slider__thumb"
        style={{ insetInlineStart: `${percent}%` }}
        onKeyDown={onKeyDown}
      />
    </div>
  )
}

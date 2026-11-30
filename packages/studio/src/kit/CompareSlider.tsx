// CompareSlider: before/after comparison in three modes: a draggable divider ("slider"), two panes ("side-by-side")
// or one image with a before/after toggle ("single"). The divider is a role="slider" (arrows, Page keys, Home/End) and
// the whole stage is draggable with pointer capture. Layout from the Studio Enhance design (.st-compare).
import { useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { cx } from './cx.ts'
import { IconChevronsHorizontal, IconSideBySide, IconSingle, IconSplit } from './icons.tsx'
import { useKitStyles } from './styles.ts'
import { valueForKey, valueFromPointer } from './slider-math.ts'
import { useControllable } from './use-controllable.ts'

export type CompareMode = 'slider' | 'side-by-side' | 'single'
export type CompareSide = 'before' | 'after'
/** An image URL, or any element (a video, a canvas). */
export type CompareSource = string | ReactNode

export interface CompareSliderProps {
  before: CompareSource
  after: CompareSource
  /** Overlay tags ("Before · 1536 × 1024"); also the pane captions and single-mode toggle names. */
  beforeLabel?: string
  afterLabel?: string
  /** Alt text when `before`/`after` are URLs. */
  beforeAlt?: string
  afterAlt?: string
  mode?: CompareMode
  defaultMode?: CompareMode
  onModeChange?: (mode: CompareMode) => void
  /** Show the three-way mode switch in the bottom-right corner. */
  modeSwitch?: boolean
  /** Divider position, 0-100 (percent of the width showing "before"). */
  position?: number
  defaultPosition?: number
  onPositionChange?: (position: number) => void
  /** Side shown in `single` mode. */
  side?: CompareSide
  defaultSide?: CompareSide
  onSideChange?: (side: CompareSide) => void
  /** CSS aspect-ratio of the stage, e.g. `3 / 2` (default). */
  aspectRatio?: string | number
  /** Accessible name of the divider. */
  label?: string
  /** Names for the mode switch buttons. */
  modeLabels?: Record<CompareMode, string>
  className?: string | undefined
  style?: CSSProperties | undefined
}

const DEFAULT_MODE_LABELS: Record<CompareMode, string> = { slider: 'Slider', 'side-by-side': 'Side by side', single: 'Single' }
const MODE_ICON: Record<CompareMode, typeof IconSplit> = { slider: IconSplit, 'side-by-side': IconSideBySide, single: IconSingle }
const MODES: readonly CompareMode[] = ['slider', 'side-by-side', 'single']

function renderSource(source: CompareSource, alt: string): ReactNode {
  return typeof source === 'string' ? <img src={source} alt={alt} draggable={false} className="dk-compare__media" /> : source
}

/** The three-way view switch on its own, for placing in your own toolbar. */
export function CompareModeSwitch({ mode, onChange, labels = DEFAULT_MODE_LABELS, className }: {
  mode: CompareMode
  onChange: (mode: CompareMode) => void
  labels?: Record<CompareMode, string>
  className?: string | undefined
}) {
  useKitStyles()
  return (
    <div role="group" aria-label="Comparison view" className={cx('dk-compare__modes', className)}>
      {MODES.map((value) => {
        const Icon = MODE_ICON[value]
        return (
          <button key={value} type="button" aria-label={labels[value]} aria-pressed={mode === value} title={labels[value]} className="dk-compare__mode" onClick={() => onChange(value)}>
            <Icon size={14} />
          </button>
        )
      })}
    </div>
  )
}

export function CompareSlider({
  before, after, beforeLabel = 'Before', afterLabel = 'After', beforeAlt = '', afterAlt = '', mode: modeProp, defaultMode = 'slider', onModeChange,
  modeSwitch = false, position: positionProp, defaultPosition = 50, onPositionChange, side: sideProp, defaultSide = 'after', onSideChange,
  aspectRatio = '3 / 2', label = 'Comparison position', modeLabels = DEFAULT_MODE_LABELS, className, style,
}: CompareSliderProps) {
  useKitStyles()
  const [mode, setMode] = useControllable(modeProp, defaultMode, onModeChange)
  const [position, setPosition] = useControllable(positionProp, defaultPosition, onPositionChange)
  const [side, setSide] = useControllable(sideProp, defaultSide, onSideChange)
  const stage = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)

  const fromPointer = (event: PointerEvent): number => {
    const rect = stage.current?.getBoundingClientRect()
    const rtl = stage.current !== null && getComputedStyle(stage.current).direction === 'rtl'
    return valueFromPointer(event.clientX, rect?.left ?? 0, rect?.width ?? 0, 0, 100, 0.1, rtl)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const next = valueForKey(event.key, position, 0, 100, 1, 10)
    if (next === undefined) return
    event.preventDefault()
    // Shift multiplies the arrow step, the usual slider convention.
    setPosition(event.shiftKey && event.key.startsWith('Arrow') ? valueForKey(event.key, position, 0, 100, 10, 10) ?? next : next)
  }

  const aspect = typeof aspectRatio === 'number' ? String(aspectRatio) : aspectRatio
  const pos = `${position}%`
  const switcher = modeSwitch && <CompareModeSwitch mode={mode} onChange={setMode} labels={modeLabels} className="dk-compare__switch" />

  if (mode === 'side-by-side') {
    return (
      <div className={cx('dk-compare', 'dk-compare--panes', className)} data-mode={mode} style={style}>
        <div className="dk-compare__panes">
          <figure className="dk-compare__pane">
            <div className="dk-compare__frame" style={{ aspectRatio: aspect }}>{renderSource(before, beforeAlt)}</div>
            <figcaption className="dk-compare__caption">{beforeLabel}</figcaption>
          </figure>
          <figure className="dk-compare__pane">
            <div className="dk-compare__frame" style={{ aspectRatio: aspect }}>{renderSource(after, afterAlt)}</div>
            <figcaption className="dk-compare__caption">{afterLabel}</figcaption>
          </figure>
        </div>
        {switcher}
      </div>
    )
  }

  if (mode === 'single') {
    return (
      <div className={cx('dk-compare', className)} data-mode={mode} style={{ aspectRatio: aspect, ...style }}>
        <div className="dk-compare__layer">{renderSource(side === 'before' ? before : after, side === 'before' ? beforeAlt : afterAlt)}</div>
        <div role="group" aria-label="Shown version" className="dk-compare__toggle">
          {(['before', 'after'] as const).map((value) => (
            <button key={value} type="button" aria-pressed={side === value} className="dk-compare__tag dk-compare__tag--button" onClick={() => setSide(value)}>
              {value === 'before' ? beforeLabel : afterLabel}
            </button>
          ))}
        </div>
        {switcher}
      </div>
    )
  }

  return (
    <div
      ref={stage}
      className={cx('dk-compare', className)}
      data-mode={mode}
      data-dragging={dragging ? '' : undefined}
      style={{ aspectRatio: aspect, '--dk-compare-pos': pos, ...style } as CSSProperties}
      onPointerDown={(event) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest('.dk-compare__modes') !== null) return
        event.currentTarget.setPointerCapture?.(event.pointerId)
        event.currentTarget.querySelector<HTMLElement>('.dk-compare__divider')?.focus({ preventScroll: true })
        setDragging(true)
        setPosition(fromPointer(event))
      }}
      onPointerMove={(event) => { if (dragging) setPosition(fromPointer(event)) }}
      onPointerUp={(event) => { setDragging(false); event.currentTarget.releasePointerCapture?.(event.pointerId) }}
      onPointerCancel={() => setDragging(false)}
    >
      <div className="dk-compare__layer">{renderSource(after, afterAlt)}</div>
      <div className="dk-compare__layer dk-compare__before">{renderSource(before, beforeAlt)}</div>
      <span className="dk-compare__tag dk-compare__tag--before">{beforeLabel}</span>
      <span className="dk-compare__tag dk-compare__tag--after">{afterLabel}</span>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        aria-valuetext={`${Math.round(position)}% ${beforeLabel}`}
        className="dk-compare__divider"
        onKeyDown={onKeyDown}
      >
        <span className="dk-compare__handle"><IconChevronsHorizontal size={16} /></span>
      </div>
      {switcher}
    </div>
  )
}

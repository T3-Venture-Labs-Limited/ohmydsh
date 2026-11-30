// Value maths shared by Slider and CompareSlider: snapping to a step grid without float drift, pointer position to value.

/** Decimal places of `step` (0.05 -> 2), so snapped values print cleanly. */
export function decimals(step: number): number {
  const text = String(step)
  const point = text.indexOf('.')
  return point === -1 ? 0 : text.length - point - 1
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Snap to the nearest `min + n * step`, clamped into `[min, max]`. */
export function snap(value: number, min: number, max: number, step: number): number {
  if (step <= 0) return clamp(value, min, max)
  const base = Number.isFinite(min) ? min : 0
  const snapped = base + Math.round((value - base) / step) * step
  return Number(clamp(snapped, min, max).toFixed(Math.max(decimals(step), decimals(min))))
}

/** Value under a pointer at `clientX` for a track spanning `[left, left + width]`; mirrored for RTL. */
export function valueFromPointer(clientX: number, left: number, width: number, min: number, max: number, step: number, rtl = false): number {
  if (width <= 0) return min
  const ratio = clamp((clientX - left) / width, 0, 1)
  return snap(min + (rtl ? 1 - ratio : ratio) * (max - min), min, max, step)
}

/** The value a key press asks for, or `undefined` when the key does nothing. */
export function valueForKey(key: string, value: number, min: number, max: number, step: number, largeStep: number): number | undefined {
  switch (key) {
    case 'ArrowRight': case 'ArrowUp': return snap(value + step, min, max, step)
    case 'ArrowLeft': case 'ArrowDown': return snap(value - step, min, max, step)
    case 'PageUp': return snap(value + largeStep, min, max, step)
    case 'PageDown': return snap(value - largeStep, min, max, step)
    case 'Home': return min
    case 'End': return max
    default: return undefined
  }
}

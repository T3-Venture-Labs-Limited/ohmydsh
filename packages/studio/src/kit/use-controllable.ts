import { useCallback, useRef, useState } from 'react'

/** Controlled-or-not state: `value` wins when defined; `onChange` always fires on a change request. */
export function useControllable<T>(value: T | undefined, defaultValue: T, onChange?: (next: T) => void): [T, (next: T) => void] {
  const [inner, setInner] = useState(defaultValue)
  const controlled = value !== undefined
  const current = controlled ? value : inner
  const latest = useRef({ onChange, controlled, current })
  latest.current = { onChange, controlled, current }
  const set = useCallback((next: T) => {
    if (Object.is(next, latest.current.current)) return
    if (!latest.current.controlled) setInner(next)
    latest.current.onChange?.(next)
  }, [])
  return [current, set]
}

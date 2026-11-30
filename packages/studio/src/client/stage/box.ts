// Measure an element's content box (ResizeObserver; absent in jsdom → a fixed fallback so layout code still runs there).
import { useCallback, useEffect, useRef, useState } from 'react'

export interface Box { width: number; height: number }
export const FALLBACK_BOX: Box = { width: 880, height: 560 }

export function useBox(): [(node: HTMLElement | null) => void, Box] {
  const [box, setBox] = useState<Box>(FALLBACK_BOX)
  const observer = useRef<ResizeObserver | undefined>(undefined)
  const ref = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect()
    observer.current = undefined
    if (node === null || typeof ResizeObserver === 'undefined') return
    const read = (width: number, height: number): void => {
      const w = Math.floor(width); const h = Math.floor(height)
      if (w > 0 && h > 0) setBox((b) => (b.width === w && b.height === h ? b : { width: w, height: h }))
    }
    const rect = node.getBoundingClientRect()
    const style = getComputedStyle(node)
    read(rect.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), rect.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom))
    observer.current = new ResizeObserver((entries) => { const r = entries[0]?.contentRect; if (r !== undefined) read(r.width, r.height) })
    observer.current.observe(node)
  }, [])
  useEffect(() => () => { observer.current?.disconnect() }, [])
  return [ref, box]
}

/** The height of an element as laid out (ResizeObserver); undefined until measured and always in jsdom. */
export function useHeight(): [(node: HTMLElement | null) => void, number | undefined] {
  const [height, setHeight] = useState<number | undefined>(undefined)
  const observer = useRef<ResizeObserver | undefined>(undefined)
  const ref = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect()
    observer.current = undefined
    if (node === null) { setHeight(undefined); return }
    if (typeof ResizeObserver === 'undefined') return
    const read = (h: number): void => { const next = Math.ceil(h); setHeight((prev) => (prev === next ? prev : next)) }
    read(node.getBoundingClientRect().height)
    observer.current = new ResizeObserver((entries) => { const r = entries[0]; if (r !== undefined) read(r.borderBoxSize?.[0]?.blockSize ?? r.contentRect.height) })
    observer.current.observe(node)
  }, [])
  useEffect(() => () => { observer.current?.disconnect() }, [])
  return [ref, height]
}

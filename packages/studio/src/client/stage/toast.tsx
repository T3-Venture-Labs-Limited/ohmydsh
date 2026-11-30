// Tiny status toasts for the stage (copy, delete, variation started, errors). One live region, auto-dismiss, no dependency on the old workbench context.
import { useEffect } from 'react'
import { createStore, useStore } from '../workbench/store.js'

interface Toast { id: number; text: string; tone: 'ok' | 'error' }
const toasts = createStore<readonly Toast[]>([])
let next = 1
const TTL_MS = 3200

export function toast(text: string, tone: Toast['tone'] = 'ok'): void {
  const id = next++
  toasts.set((list) => [...list.slice(-2), { id, text, tone }])
  setTimeout(() => { toasts.set((list) => list.filter((t) => t.id !== id)) }, TTL_MS)
}
export const errorMessage = (error: unknown, fallback: string): string => (error instanceof Error && error.message !== '' ? error.message : fallback)
/** Test seam. */
export function clearToasts(): void { toasts.set([]) }

export function StageToasts() {
  const list = useStore(toasts, (s) => s)
  useEffect(() => () => { clearToasts() }, [])
  return (
    <div className="svs-toasts" role="status" aria-live="polite">
      {list.map((t) => <div key={t.id} className="svs-toast" data-tone={t.tone}>{t.text}</div>)}
    </div>
  )
}

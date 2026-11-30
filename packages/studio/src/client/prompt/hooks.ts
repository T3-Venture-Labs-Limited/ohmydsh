// Data hooks of the prompt box: input asset records, the debounced estimate, the recent assets shown in the picker.
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../workbench/api.js'
import { assetCache, cacheAssets } from '../workbench/gallery-data.js'
import { useStore } from '../workbench/store.js'
import type { AssetRecord, EstimateResult } from '../workbench/types.js'
import type { AssetLookup } from './logic.js'

/** Resolve draft input ids to records: the shared cache first, the host for the rest (once per id). */
export function useAssetLookup(ids: readonly string[]): AssetLookup {
  const cache = useStore(assetCache, (s) => s)
  const asked = useRef(new Set<string>())
  const key = ids.join(',')
  useEffect(() => {
    for (const id of ids) {
      if (cache[id] !== undefined || asked.current.has(id)) continue
      asked.current.add(id)
      api.asset(id).then((r) => { cacheAssets([r.asset]) }, () => { /* gone: the tile shows a placeholder */ })
    }
  }, [key, cache]) // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => (id: string) => cache[id], [cache])
}

export interface EstimateState { estimate: EstimateResult | undefined; pending: boolean }

/**
 * POST /estimate for a request body, after `delay` ms of quiet. Never spends. The same body is asked once; a newer body cancels an older
 * answer. `undefined` clears it.
 */
export function useEstimate(body: Record<string, unknown> | undefined, delay = 350): EstimateState {
  const key = body === undefined ? '' : JSON.stringify(body)
  const [state, setState] = useState<EstimateState & { key: string }>({ estimate: undefined, pending: false, key: '' })
  useEffect(() => {
    if (key === '') { setState({ estimate: undefined, pending: false, key }); return }
    let live = true
    setState((s) => ({ ...s, pending: true }))
    const timer = setTimeout(() => {
      api.estimate(JSON.parse(key)).then(
        (estimate) => { if (live) setState({ estimate, pending: false, key }) },
        () => { if (live) setState({ estimate: undefined, pending: false, key }) },
      )
    }, delay)
    return () => { live = false; clearTimeout(timer) }
  }, [key, delay])
  return { estimate: state.key === key ? state.estimate : undefined, pending: state.pending || state.key !== key }
}

/** Recent assets of a kind for the picker: this chat's first, everything when the chat has none. */
export function useRecentAssets(kind: 'image' | 'video' | 'media', sessionId: string | undefined, enabled: boolean): { items: AssetRecord[]; scoped: boolean; loading: boolean } {
  const [state, setState] = useState<{ items: AssetRecord[]; scoped: boolean; loading: boolean }>({ items: [], scoped: false, loading: false })
  useEffect(() => {
    if (!enabled) return
    let live = true
    setState((s) => ({ ...s, loading: true }))
    const base = kind === 'media' ? {} : { kind }
    void (async () => {
      try {
        let page = sessionId === undefined ? undefined : await api.assets({ ...base, session: sessionId }, { limit: 18 })
        let scoped = page !== undefined && page.items.length > 0
        if (page === undefined || page.items.length === 0) page = await api.assets(base, { limit: 18 })
        if (!live) return
        cacheAssets(page.items)
        setState({ items: page.items, scoped, loading: false })
      } catch { if (live) setState({ items: [], scoped: false, loading: false }) }
    })()
    return () => { live = false }
  }, [kind, sessionId, enabled])
  return state
}

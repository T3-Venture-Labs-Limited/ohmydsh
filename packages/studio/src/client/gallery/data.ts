// Data of the Gallery: the filtered asset list with cursor paging (`before` / `nextBefore`), live inserts from the push stream, optimistic
// patches, plus the small side lookups (scope counts, tags, collections). Pure reducers are exported for the tests.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../workbench/api.js'
import { cacheAssets, matches, patchCached } from '../workbench/gallery-data.js'
import { onAsset } from '../workbench/live.js'
import { isHelperAsset } from './helpers.js'
import type { AssetPage, AssetQuery, AssetRecord, Scopes } from '../workbench/types.js'

export const PAGE_SIZE = 60

export interface ListSlice { items: AssetRecord[]; total: number }

/** Merge a fetched page: replace the list, or append the page skipping ids already present. */
export function mergePage(prev: ListSlice, page: AssetPage, replace: boolean): ListSlice {
  if (replace) return { items: page.items, total: page.total }
  const seen = new Set(prev.items.map((i) => i.id))
  return { items: [...prev.items, ...page.items.filter((i) => !seen.has(i.id))], total: page.total }
}

/**
 * A pushed asset against the current list: a deleted one leaves, a known one is replaced in place (or leaves when an edit made it stop matching),
 * a new one that matches the filters is inserted by time (newest first). Search and collection filters resolve server-side, so a push never
 * inserts under them; `sort=oldest` is never touched (a new asset belongs to the end, which is not loaded).
 */
export function applyLive(prev: ListSlice, asset: AssetRecord, query: AssetQuery, hideHelpers = false): ListSlice {
  const at = prev.items.findIndex((i) => i.id === asset.id)
  if (asset.deletedAt !== undefined || (hideHelpers && isHelperAsset(asset))) {
    if (at < 0) return prev
    return { items: prev.items.filter((i) => i.id !== asset.id), total: Math.max(0, prev.total - 1) }
  }
  if (at >= 0) {
    const stillMatches = query.q !== undefined || query.collection !== undefined || query.parent !== undefined || matches(asset, { ...query, sort: 'newest' })
    if (!stillMatches) return { items: prev.items.filter((i) => i.id !== asset.id), total: Math.max(0, prev.total - 1) }
    const items = prev.items.slice(); items[at] = asset
    return { items, total: prev.total }
  }
  if (!matches(asset, query)) return prev
  const index = prev.items.findIndex((i) => i.createdAt <= asset.createdAt)
  const items = prev.items.slice()
  if (index < 0) items.push(asset); else items.splice(index, 0, asset)
  return { items, total: prev.total + 1 }
}

export interface GalleryList {
  items: AssetRecord[]
  total: number
  /** First page in flight (skeleton tiles). */
  loading: boolean
  loadingMore: boolean
  error: string | undefined
  hasMore: boolean
  more: () => void
  reload: () => void
  update: (id: string, patch: Partial<AssetRecord>) => void
  remove: (ids: readonly string[]) => void
}

/**
 * `hideHelpers` drops mask / grown-canvas assets client-side (see helpers.ts). They are counted out of `total` as pages arrive, so the
 * numbers shown match what is listed; the scope counts from /scopes still include them (a server-side exclusion would fix that).
 */
export function useGalleryList(query: AssetQuery, enabled = true, hideHelpers = false): GalleryList {
  const [slice, setSlice] = useState<ListSlice>({ items: [], total: 0 })
  const [loading, setLoading] = useState(enabled)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const cursor = useRef<string | undefined>(undefined)
  const generation = useRef(0)
  const queryRef = useRef(query)
  queryRef.current = query
  const hideRef = useRef(hideHelpers)
  hideRef.current = hideHelpers
  const hidden = useRef(0)
  const key = JSON.stringify([query, hideHelpers])
  const visible = (page: AssetPage): AssetPage => {
    if (!hideRef.current) return page
    const items = page.items.filter((item) => !isHelperAsset(item))
    hidden.current += page.items.length - items.length
    return { ...page, items, total: Math.max(items.length, page.total - hidden.current) }
  }

  const first = useCallback(async (reset: boolean) => {
    const mine = ++generation.current
    cursor.current = undefined
    hidden.current = 0
    setLoading(true); setLoadingMore(false)
    if (reset) setSlice({ items: [], total: 0 })
    try {
      const raw = await api.assets(queryRef.current, { limit: PAGE_SIZE })
      if (mine !== generation.current) return
      cacheAssets(raw.items)
      const page = visible(raw)
      cursor.current = raw.nextBefore
      setSlice((prev) => mergePage(prev, page, true))
      setError(undefined)
    } catch (e) {
      if (mine === generation.current) setError(e instanceof Error ? e.message : String(e))
    } finally {
      if (mine === generation.current) setLoading(false)
    }
  }, [])

  useEffect(() => { if (enabled) void first(true) }, [key, enabled, first])

  const more = useCallback(() => {
    const before = cursor.current
    if (before === undefined || loadingMore || loading) return
    const mine = generation.current
    setLoadingMore(true)
    void api.assets(queryRef.current, { limit: PAGE_SIZE, before }).then((raw) => {
      if (mine !== generation.current) return
      cacheAssets(raw.items)
      const page = visible(raw)
      cursor.current = raw.nextBefore
      setSlice((prev) => mergePage(prev, page, false))
    }, (e: unknown) => {
      if (mine === generation.current) setError(e instanceof Error ? e.message : String(e))
    }).finally(() => { if (mine === generation.current) setLoadingMore(false) })
  }, [loading, loadingMore])

  useEffect(() => onAsset((asset) => {
    cacheAssets([asset])
    setSlice((prev) => applyLive(prev, asset, queryRef.current, hideRef.current))
  }), [])

  const update = useCallback((id: string, patch: Partial<AssetRecord>) => {
    setSlice((prev) => {
      const items = prev.items.map((i) => (i.id === id ? { ...i, ...patch } : i))
      // Un-favouriting under the Favourites filter makes it leave the list.
      return queryRef.current.favorite === true && patch.favorite === false ? { items: items.filter((i) => i.id !== id), total: Math.max(0, prev.total - 1) } : { items, total: prev.total }
    })
    patchCached(id, patch)
  }, [])
  const remove = useCallback((ids: readonly string[]) => {
    const gone = new Set(ids)
    setSlice((prev) => ({ items: prev.items.filter((i) => !gone.has(i.id)), total: Math.max(0, prev.total - ids.length) }))
  }, [])
  const reload = useCallback(() => { void first(false) }, [first])

  const hasMore = cursor.current !== undefined && slice.items.length < slice.total
  return useMemo(() => ({ items: slice.items, total: slice.total, loading, loadingMore, error, hasMore, more, reload, update, remove }), [slice, loading, loadingMore, error, hasMore, more, reload, update, remove])
}

/* ---------------------------------- side lookups ---------------------------------- */

/** Counts per scope (GET /scopes). Refreshed on mount, when `refreshKey` changes, and (debounced) after a pushed asset. No polling. */
export function useScopes(refreshKey: string): Scopes | undefined {
  const [scopes, setScopes] = useState<Scopes | undefined>()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const alive = useRef(true)
  const load = useCallback(() => { void api.scopes({ limit: 1000 }).then((s) => { if (alive.current) setScopes(s) }, () => undefined) }, [])
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false } }, [load, refreshKey])
  useEffect(() => onAsset(() => {
    if (timer.current !== undefined) clearTimeout(timer.current)
    timer.current = setTimeout(load, 1500)
  }), [load])
  useEffect(() => () => { if (timer.current !== undefined) clearTimeout(timer.current) }, [])
  return scopes
}

export interface LibraryMeta {
  tags: { tag: string; count: number }[]
  collections: { id: string; name: string; count: number }[]
  stats: { count: number; bytes: number } | undefined
  refresh: () => void
}
/** Tags, collections and storage stats (menus and dialogs); loaded once, refreshed by `refresh()`. */
export function useLibraryMeta(): LibraryMeta {
  const [tags, setTags] = useState<LibraryMeta['tags']>([])
  const [collections, setCollections] = useState<LibraryMeta['collections']>([])
  const [stats, setStats] = useState<LibraryMeta['stats']>()
  const alive = useRef(true)
  const refresh = useCallback(() => {
    void api.tags().then((r) => { if (alive.current) setTags(r.tags) }, () => undefined)
    void api.collections().then((r) => { if (alive.current) setCollections(r.collections) }, () => undefined)
    void api.stats().then((r) => { if (alive.current) setStats(r) }, () => undefined)
  }, [])
  useEffect(() => { alive.current = true; refresh(); return () => { alive.current = false } }, [refresh])
  return useMemo(() => ({ tags, collections, stats, refresh }), [tags, collections, stats, refresh])
}

/** Model ids seen in any list this session (so the Model menu offers models that exist in the gallery even when a filter hides them now). */
const seenModels = new Set<string>()
export function rememberModels(items: readonly AssetRecord[]): void { for (const item of items) if (item.modelId !== undefined) seenModels.add(item.modelId) }
export const modelsSeen = (): string[] => [...seenModels]
export function resetSeenModels(): void { seenModels.clear() }

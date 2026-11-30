// Asset cache shared by every surface, the simple-filter matcher for live inserts, optimistic favourite toggles.
import { api } from './api.js'
import type { AssetQuery, AssetRecord } from './types.js'
import { createStore } from './store.js'

/** Asset records seen anywhere (so lightbox/tool cards render instantly and stay in sync). */
export const assetCache = createStore<Record<string, AssetRecord>>({})
export function cacheAssets(items: readonly AssetRecord[]): void {
  assetCache.set(state => { const next = { ...state }; for (const item of items) next[item.id] = item; return next })
}
export function patchCached(id: string, patch: Partial<AssetRecord>): void {
  assetCache.set(state => (state[id] === undefined ? state : { ...state, [id]: { ...state[id]!, ...patch } }))
}

/** Same normalisation the host applies to a workspace root, minus the filesystem part: no trailing slash. */
export const sameRoot = (a: string | undefined, b: string | undefined): boolean => a !== undefined && b !== undefined && a.replace(/\/+$/, '') === b.replace(/\/+$/, '')

export function matches(asset: AssetRecord, query: AssetQuery): boolean {
  if (asset.deletedAt !== undefined) return false
  // A new asset is the newest one: with oldest-first it belongs to the end of the list, which is not loaded yet.
  if (query.sort === 'oldest') return false
  if (query.session !== undefined && asset.sessionId !== query.session) return false
  if (query.workspace !== undefined && !sameRoot(asset.workspaceRoot, query.workspace)) return false
  if (query.noSession === true && asset.sessionId !== undefined) return false
  if (query.kind !== undefined && asset.kind !== query.kind) return false
  if (query.favorite === true && !asset.favorite) return false
  if (query.fromChats === true && asset.source !== 'agent' && asset.sessionId === undefined) return false
  if (query.tag !== undefined && !asset.tags.includes(query.tag)) return false
  if (query.excludeTags !== undefined && query.excludeTags.some((tag) => asset.tags.includes(tag))) return false
  if (query.model !== undefined && asset.modelId !== query.model) return false
  if (query.q !== undefined && query.q.trim() !== '') return false // text/collection/parent filters are resolved server-side
  if (query.collection !== undefined || query.parent !== undefined) return false
  return true
}

export async function toggleFavorite(asset: AssetRecord, update: (id: string, patch: Partial<AssetRecord>) => void): Promise<void> {
  const next = !asset.favorite
  update(asset.id, { favorite: next })
  try { await api.patchAsset(asset.id, { favorite: next }) } catch { update(asset.id, { favorite: !next }) }
}

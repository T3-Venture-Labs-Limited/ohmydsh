// Pure filter logic of the Gallery: which scopes are usable, how the persisted GalleryFilters + the Studio scope turn into a GET /assets query,
// and the counts shown on the scope segments. No React.
import type { AssetQuery } from '../workbench/types.js'
import { setGallery, type Scope, type GalleryFilters } from '../page/studio-store.js'
import { normalisePath } from '../page/scope-resolve.js'
import type { Scopes } from '../workbench/types.js'

export type ScopeKind = GalleryFilters['scope']
/** setGallery removes an optional filter when it is passed `undefined`; the store's own type does not say so under exactOptionalPropertyTypes. */
export type GalleryPatch = { [K in keyof GalleryFilters]?: GalleryFilters[K] | undefined }
export const patchGallery = (patch: GalleryPatch): void => { setGallery(patch as Partial<GalleryFilters>) }

/** Local filters that are not part of the persisted GalleryFilters (menu items): tag, collection, items without a session, a pinned workspace. */
export interface ExtraFilters {
  tag?: string
  collection?: string
  /** Only items that belong to no session (imports, renders, legacy). Applies to the All scope only. */
  noSession?: boolean
  /** A workspace chosen from an asset's detail card ("Filter"); wins over the Studio scope. */
  pinWorkspace?: { root: string; title: string }
}

export type ScopeUnavailable = 'none' | 'no-session' | 'no-workspace'
export interface ScopeAvailability { session: boolean; workspace: boolean; sessionWhy?: ScopeUnavailable; workspaceWhy?: ScopeUnavailable }

/** "This session" needs a session in the scope; "This workspace" needs the session's workspace. "No session" (picked, no id) disables both. */
export function scopeAvailability(scope: Scope): ScopeAvailability {
  const noSessionPicked = scope.source === 'picked' && scope.sessionId === undefined
  const session = scope.sessionId !== undefined
  const workspace = scope.workspaceRoot !== undefined
  return {
    session, workspace,
    ...(session ? {} : { sessionWhy: noSessionPicked ? 'no-session' as const : 'none' as const }),
    ...(workspace ? {} : { workspaceWhy: noSessionPicked ? 'no-session' as const : scope.sessionId === undefined ? 'none' as const : 'no-workspace' as const }),
  }
}

/** The scope the grid actually shows: a persisted choice the current Studio scope cannot satisfy falls back to All sessions. */
export function effectiveScope(wanted: ScopeKind, scope: Scope): ScopeKind {
  const a = scopeAvailability(scope)
  if (wanted === 'session') return a.session ? 'session' : 'all'
  if (wanted === 'workspace') return a.workspace ? 'workspace' : 'all'
  return 'all'
}

/** GET /assets query for the filters (scope → session / workspace / noSession; kind, favourite, model, q, sort straight through). */
export function filtersToQuery(filters: GalleryFilters, scope: Scope, extra: ExtraFilters = {}): AssetQuery {
  const query: AssetQuery = { sort: filters.sort }
  const kind = effectiveScope(filters.scope, scope)
  if (extra.pinWorkspace !== undefined) query.workspace = extra.pinWorkspace.root
  else if (kind === 'session') query.session = scope.sessionId!
  else if (kind === 'workspace') query.workspace = scope.workspaceRoot!
  else if (extra.noSession === true) query.noSession = true
  if (filters.kind !== undefined) query.kind = filters.kind
  if (filters.favorite === true) query.favorite = true
  if (filters.model !== undefined && filters.model !== '') query.model = filters.model
  const q = filters.q?.trim()
  if (q !== undefined && q !== '') query.q = q
  if (extra.tag !== undefined && extra.tag !== '') query.tag = extra.tag
  if (extra.collection !== undefined && extra.collection !== '') query.collection = extra.collection
  return query
}

/** Any filter beyond the scope narrows the list (drives which empty state shows). */
export function hasNarrowing(query: AssetQuery): boolean {
  return query.kind !== undefined || query.favorite === true || query.model !== undefined || query.q !== undefined || query.tag !== undefined || query.collection !== undefined
}

export interface ScopeCounts { all: number; workspace?: number; session?: number }

/** Counts for the three segments from GET /scopes (live assets only). */
export function scopeSegmentCounts(scopes: Scopes | undefined, scope: Scope): ScopeCounts | undefined {
  if (scopes === undefined) return undefined
  const all = scopes.sessions.reduce((n, s) => n + s.count, 0) + scopes.noSession
  const root = scope.workspaceRoot === undefined ? undefined : normalisePath(scope.workspaceRoot)
  const workspace = root === undefined ? undefined : (scopes.workspaces.find((w) => normalisePath(w.root) === root)?.count ?? 0)
  const session = scope.sessionId === undefined ? undefined : (scopes.sessions.find((s) => s.id === scope.sessionId)?.count ?? 0)
  return { all, ...(workspace === undefined ? {} : { workspace }), ...(session === undefined ? {} : { session }) }
}

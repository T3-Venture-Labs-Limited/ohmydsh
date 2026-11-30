// Pure helpers behind the scope pill and the scope bridge: session → workspace resolution, the localStorage fallback for the
// "current session", and the recent-session list grouped by workspace. No React, no DSH imports (structural types only).
import type { Scope } from './studio-store.js'

/** The slice of DSH's `useSessions` snapshot the page reads (SessionSummary). */
export interface SessionRow { id: string; title?: string; displayTitle?: string; cwd?: string; origin?: string; running?: boolean; blank?: boolean; updatedAt?: number }
export interface SessionsLike { ids?: readonly string[]; byId?: Readonly<Record<string, SessionRow | undefined>> }
/** The slice of DSH's `useWorkspaces` snapshot the page reads (WorkspaceView). */
export interface WorkspaceRow { workspaceId?: string; path: string; title: string; sessionIds?: readonly string[] }
export interface WorkspacesLike { items?: readonly WorkspaceRow[] }
export type SelectorHook<T> = <S>(select: (state: T) => S) => S

/** Same normalisation the host uses for `workspace_root`: no trailing slash (the root itself stays `/`). */
export function normalisePath(path: string): string {
  const trimmed = path.replace(/[\\/]+$/u, '')
  return trimmed === '' ? path.slice(0, 1) : trimmed
}
export const basename = (path: string): string => { const n = normalisePath(path); return n.slice(Math.max(n.lastIndexOf('/'), n.lastIndexOf('\\')) + 1) || n }

/** What the Gallery calls a chat that no longer exists (the host labels those "Untitled session"). */
export const DELETED_CHAT = 'Deleted chat'
export const HOST_UNTITLED = 'Untitled session'
/** A title from GET /scopes: the host's placeholder for a missing chat becomes "Deleted chat". */
export const scopeTitle = (title: string | undefined): string => (title === undefined || title === '' || title === HOST_UNTITLED ? DELETED_CHAT : title)

export const sessionTitle = (row: SessionRow | undefined, id: string): string => {
  const title = row?.displayTitle ?? row?.title
  return title !== undefined && title !== '' ? title : `Session ${id.slice(0, 8)}`
}

/** Workspace of a session: the Workspace that lists it, else the one whose path is the session's cwd, else the cwd itself. */
export function workspaceOf(sessionId: string, row: SessionRow | undefined, workspaces: readonly WorkspaceRow[]): { root?: string; title?: string } {
  const cwd = row?.cwd === undefined ? undefined : normalisePath(row.cwd)
  const byMembership = workspaces.find((w) => w.sessionIds?.includes(sessionId) === true)
  const byPath = cwd === undefined ? undefined : workspaces.find((w) => normalisePath(w.path) === cwd)
  const hit = byPath ?? byMembership
  const root = cwd ?? (hit === undefined ? undefined : normalisePath(hit.path))
  if (root === undefined) return {}
  return { root, title: hit?.title ?? basename(root) }
}

/** Titles and workspace for a session id, as stored on the scope. */
export function deriveScope(sessionId: string, sessions: SessionsLike | undefined, workspaces: WorkspacesLike | undefined): Omit<Scope, 'source' | 'sessionId'> {
  const row = sessions?.byId?.[sessionId]
  const ws = workspaceOf(sessionId, row, workspaces?.items ?? [])
  return {
    ...(row === undefined ? {} : { sessionTitle: sessionTitle(row, sessionId) }),
    ...(ws.root === undefined ? {} : { workspaceRoot: ws.root }),
    ...(ws.title === undefined ? {} : { workspaceTitle: ws.title }),
  }
}

/* ---------------------------------- the "current session" fallback ---------------------------------- */

export const CURRENT_SESSION_KEY = 'dsh.sessions.current'

/**
 * DSH keeps its main-view selection in `localStorage['dsh.sessions.current']` (a persisted snapshot store; the exact envelope is not
 * documented, so read it defensively: a bare id, `{sessionId}` or the same one level down under `state`/`value`/`data`).
 */
export function parseStoredSession(raw: string | null | undefined): string | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined
  let value: unknown = raw
  try { value = JSON.parse(raw) } catch { /* a bare id */ }
  return findSessionId(value, 0)
}
function findSessionId(value: unknown, depth: number): string | undefined {
  if (typeof value === 'string') return value === '' ? undefined : value
  if (value === null || typeof value !== 'object' || depth > 2) return undefined
  const object = value as Record<string, unknown>
  if (typeof object['sessionId'] === 'string' && object['sessionId'] !== '') return object['sessionId']
  for (const key of ['state', 'value', 'data', 'snapshot']) { const hit = findSessionId(object[key], depth + 1); if (hit !== undefined) return hit }
  return undefined
}

export function readStoredCurrentSession(): string | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : parseStoredSession(localStorage.getItem(CURRENT_SESSION_KEY)) } catch { return undefined }
}

/* ---------------------------------- recent sessions for the scope pill ---------------------------------- */

export interface ScopeSessionItem { id: string; title: string; updatedAt: number; running: boolean; /** Assets filed under it (GET /scopes). */ count?: number }
export interface ScopeGroup { root: string; title: string; sessions: ScopeSessionItem[]; /** Assets in the workspace (GET /scopes). */ count?: number }
/** The parts of GET /scopes the pill uses. */
export interface ScopeCounts { sessions: Readonly<Record<string, number>>; workspaces: Readonly<Record<string, number>>; noSession: number }

/** Index a GET /scopes answer by id / workspace root (roots normalised like the host does). */
export function scopeCounts(scopes: { sessions: readonly { id: string; count: number }[]; workspaces: readonly { root: string; count: number }[]; noSession: number } | undefined): ScopeCounts | undefined {
  if (scopes === undefined) return undefined
  return {
    sessions: Object.fromEntries(scopes.sessions.map((x) => [x.id, x.count])),
    workspaces: Object.fromEntries(scopes.workspaces.map((x) => [normalisePath(x.root), x.count])),
    noSession: scopes.noSession,
  }
}

/**
 * Recent real chats (no blank drafts, no subagent rows), newest first, capped, grouped by workspace. Groups are ordered by their
 * newest session, so the workspace the user just worked in comes first; the current session is always included.
 */
export function recentSessionGroups(sessions: SessionsLike | undefined, workspaces: WorkspacesLike | undefined, options: { limit?: number; currentId?: string | undefined; counts?: ScopeCounts | undefined } = {}): ScopeGroup[] {
  const limit = options.limit ?? 8
  const byId = sessions?.byId ?? {}
  const ids = sessions?.ids ?? Object.keys(byId)
  const rows: SessionRow[] = []
  for (const id of ids) { const row = byId[id]; if (row !== undefined && row.blank !== true && row.origin !== 'subagent') rows.push({ ...row, id }) }
  rows.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
  let picked = rows.slice(0, limit)
  // The chat we are filing under is always listed, even a blank "New Session" the user has not typed in yet.
  const currentRow = options.currentId === undefined ? undefined : byId[options.currentId]
  const current = options.currentId === undefined || currentRow === undefined ? undefined : (rows.find((r) => r.id === options.currentId) ?? { ...currentRow, id: options.currentId })
  if (current !== undefined && !picked.some((r) => r.id === current.id)) picked = [...picked.slice(0, Math.max(0, limit - 1)), current]
  const groups = new Map<string, ScopeGroup>()
  const wsList = workspaces?.items ?? []
  for (const row of picked) {
    const ws = workspaceOf(row.id, row, wsList)
    const root = ws.root ?? ''
    let group = groups.get(root)
    if (group === undefined) { group = { root, title: ws.title ?? 'No workspace', sessions: [] }; groups.set(root, group) }
    const count = options.counts?.sessions[row.id]
    group.sessions.push({ id: row.id, title: sessionTitle(row, row.id), updatedAt: row.updatedAt ?? 0, running: row.running === true, ...(count === undefined ? {} : { count }) })
  }
  if (options.counts !== undefined) for (const group of groups.values()) { const count = options.counts.workspaces[group.root]; if (count !== undefined) group.count = count }
  return [...groups.values()]
}

/** "2m", "1h", "3d" like the DSH sidebar. */
export function compactAgo(ms: number, now = Date.now()): string {
  if (ms <= 0) return ''
  const s = Math.max(0, Math.round((now - ms) / 1000))
  if (s < 60) return 'now'
  if (s < 3600) return `${String(Math.round(s / 60))}m`
  if (s < 86_400) return `${String(Math.round(s / 3600))}h`
  if (s < 86_400 * 30) return `${String(Math.round(s / 86_400))}d`
  return `${String(Math.round(s / (86_400 * 30)))}mo`
}

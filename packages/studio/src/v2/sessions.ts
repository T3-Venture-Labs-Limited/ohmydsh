/**
 * The host's view of its own sessions, as far as Studio needs it: which ids exist, what their working directory is, and what they are
 * called. Everything a client says about a session ("this job belongs to session X") is checked against this list, so a body can never
 * attribute media to a session (or a workspace) the host does not have. Workspace roots always come from here, never from a request.
 */
import { realpathSync } from 'node:fs'
import { basename, resolve } from 'node:path'

export const SESSION_ID = /^[0-9A-Za-z][0-9A-Za-z._:-]{0,119}$/
const MAX_ROOT = 500

export interface SessionInfo { id: string; cwd?: string }

export interface SessionDirectory {
  /** Every session the host lists (live, saved, archived: archiving hides a chat, it does not delete it). Headers only. */
  list(): Promise<SessionInfo[]>
  /** One session by id, or `undefined` when the host does not know it. Never throws. */
  get(id: string): Promise<SessionInfo | undefined>
  /** Current titles for these sessions, where the host can tell (missing ids simply have no entry). Never throws. */
  titles(ids: readonly string[]): Promise<Map<string, string>>
}

/** What the plugin API holds beyond the plain directory: a way to ask for the scope backfill without waiting for it. */
export interface SessionsApi extends SessionDirectory {
  /** Start the background workspace backfill if one is due (single flight, returns at once). */
  kickBackfill?(): void
}

/**
 * Normalise a working directory so equal places compare equal: absolute, symlinks resolved when the directory exists, no trailing
 * slash. `undefined` for anything that is not a usable absolute path (relative, empty, NUL, the filesystem root, too long).
 */
export function normalizeRoot(path: string | undefined): string | undefined {
  if (typeof path !== 'string' || path.length === 0 || path.length > MAX_ROOT || path.includes('\0') || !path.startsWith('/')) return undefined
  let out = resolve(path)
  try { out = realpathSync(out) } catch { /* the folder is gone: keep the lexical form */ }
  out = out.replace(/\/+$/, '')
  return out === '' || out.length > MAX_ROOT ? undefined : out
}

/** A short name for a workspace root: its folder name. */
export const workspaceTitle = (root: string): string => basename(root) || root

/** The part of `ctx.sessionQuery` this module reads. */
export interface SessionQueryLike {
  listSessions(): Promise<{ header: { id: string; cwd?: string } }[]>
  readTitle?(id: string): Promise<{ title?: string } | undefined>
  readTitleSnapshots?(ids: readonly string[]): Promise<({ sessionId: string; status: 'fulfilled'; value: { title?: { title?: string } } } | { sessionId: string; status: 'rejected' })[]>
}

/**
 * A directory over `sessionQuery`. The list is cached for a few seconds (a burst of requests is one listing) and titles for a minute.
 * Every failure turns into "unknown": a host without session history simply has no sessions to attribute to.
 */
export function createSessionDirectory(query: () => SessionQueryLike | undefined, options: { now?: () => number; listTtlMs?: number; titleTtlMs?: number } = {}): SessionDirectory {
  const now = options.now ?? Date.now
  const listTtl = options.listTtlMs ?? 5_000; const titleTtl = options.titleTtlMs ?? 60_000
  let cached: { at: number; byId: Map<string, SessionInfo> } | undefined
  let inflight: Promise<Map<string, SessionInfo>> | undefined
  const titleCache = new Map<string, { at: number; title: string | undefined }>()

  const load = async (): Promise<Map<string, SessionInfo>> => {
    if (cached !== undefined && now() - cached.at < listTtl) return cached.byId
    inflight ??= (async () => {
      const q = query()
      const byId = new Map<string, SessionInfo>()
      if (q !== undefined) {
        try {
          for (const record of await q.listSessions()) {
            const id = String(record.header.id)
            if (!SESSION_ID.test(id)) continue
            const cwd = normalizeRoot(record.header.cwd)
            byId.set(id, { id, ...(cwd === undefined ? {} : { cwd }) })
          }
        } catch { /* history unavailable: no sessions are known */ }
      }
      cached = { at: now(), byId }
      return byId
    })().finally(() => { inflight = undefined })
    return inflight
  }

  return {
    async list() { return [...(await load()).values()] },
    async get(id) { return SESSION_ID.test(id) ? (await load()).get(id) : undefined },
    async titles(ids) {
      const out = new Map<string, string>(); const missing: string[] = []
      for (const id of ids) {
        const hit = titleCache.get(id)
        if (hit !== undefined && now() - hit.at < titleTtl) { if (hit.title !== undefined) out.set(id, hit.title) } else missing.push(id)
      }
      const q = query()
      if (q === undefined || missing.length === 0) return out
      const found = new Map<string, string>()
      try {
        if (q.readTitleSnapshots !== undefined) {
          for (const r of await q.readTitleSnapshots(missing)) if (r.status === 'fulfilled' && typeof r.value.title?.title === 'string' && r.value.title.title.trim() !== '') found.set(r.sessionId, r.value.title.title.trim().slice(0, 200))
        } else if (q.readTitle !== undefined) {
          for (const id of missing) { try { const t = (await q.readTitle(id))?.title; if (typeof t === 'string' && t.trim() !== '') found.set(id, t.trim().slice(0, 200)) } catch { /* no title */ } }
        }
      } catch { /* titles are a nicety */ }
      for (const id of missing) { const title = found.get(id); titleCache.set(id, { at: now(), title }); if (title !== undefined) out.set(id, title) }
      if (titleCache.size > 2000) titleCache.clear()
      return out
    },
  }
}

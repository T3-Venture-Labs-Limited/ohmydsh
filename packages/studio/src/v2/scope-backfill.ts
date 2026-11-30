/**
 * Fills `assets.workspace_root` for assets that know their session but not its workspace (media made before schema v3, and anything made
 * while the session list was unavailable). The session's working directory comes from the host's session list.
 *
 * It never runs inside the migration: it is started in the background after boot (and when the scopes route notices work is waiting),
 * handles a small batch of sessions at a time and gives the event loop a turn between batches, so a large library does not stall the
 * host. A session the host no longer knows stays unattributed (it still shows under "All sessions" and its own session id); it is simply
 * looked at again on the next run, which is one distinct-id query and one session listing.
 */
import type { StudioCore } from './core.js'
import type { SessionDirectory } from './sessions.js'

export const SCOPE_BACKFILL_KEY = 'scope-backfill:v1'
export const SCOPE_BACKFILL_BATCH = 25
export const SCOPE_BACKFILL_YIELD_MS = 15

export interface ScopeBackfillSummary {
  /** Sessions that had assets waiting for a workspace. */
  sessions: number
  /** Assets that now have a workspace root. */
  updated: number
  /** Sessions still unattributed: gone from the host's list, or listed without a working directory. */
  unresolved: number
  at: number
}

export const readScopeBackfill = (core: Pick<StudioCore, 'db'>): ScopeBackfillSummary | undefined => {
  const raw = core.db.getSetting(SCOPE_BACKFILL_KEY)
  if (raw === undefined) return undefined
  try { return JSON.parse(raw) as ScopeBackfillSummary } catch { return undefined }
}

export async function runScopeBackfill(core: Pick<StudioCore, 'db'>, directory: Pick<SessionDirectory, 'list'>, options: { batch?: number; yieldMs?: number; now?: () => number } = {}): Promise<ScopeBackfillSummary> {
  const pending = core.db.sessionsWithoutWorkspace()
  let updated = 0; let unresolved = 0
  if (pending.length > 0) {
    const cwdOf = new Map((await directory.list()).filter(s => s.cwd !== undefined).map(s => [s.id, s.cwd!] as const))
    const batch = Math.max(1, options.batch ?? SCOPE_BACKFILL_BATCH)
    for (let i = 0; i < pending.length; i += batch) {
      const slice = pending.slice(i, i + batch)
      core.db.transaction(() => {
        for (const id of slice) {
          const root = cwdOf.get(id)
          if (root === undefined) unresolved++
          else updated += core.db.setSessionWorkspace(id, root)
        }
      })
      if (i + batch < pending.length) await new Promise<void>(resolve => setTimeout(resolve, options.yieldMs ?? SCOPE_BACKFILL_YIELD_MS))
    }
  }
  const summary: ScopeBackfillSummary = { sessions: pending.length, updated, unresolved, at: (options.now ?? Date.now)() }
  core.db.setSetting(SCOPE_BACKFILL_KEY, JSON.stringify(summary))
  return summary
}

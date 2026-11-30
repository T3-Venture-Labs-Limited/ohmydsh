/** GET /scopes: the sessions and workspaces that own gallery assets, for the All / This workspace / This session filter. Read-only. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { StudioCore } from '../core.js'
import { fail, json, url } from './http.js'
import { parseTagList } from './assets.js'
import { replyError } from './jobs.js'
import { workspaceTitle, type SessionsApi } from '../sessions.js'

export const UNTITLED_SESSION = 'Untitled session'

export interface ScopesResult {
  sessions: { id: string; title: string; workspaceRoot?: string; count: number; lastAt: number }[]
  workspaces: { root: string; title: string; count: number; lastAt: number }[]
  noSession: number
}

export async function serveScopesApi(core: StudioCore, sessions: SessionsApi | undefined, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return fail(res, 405, 'method-not-allowed')
  try {
    const limit = Math.min(Math.max(Number(url(req).searchParams.get('limit') ?? 200) || 200, 1), 1000)
    const scopes = core.db.scopes(limit, parseTagList(url(req).searchParams.get('excludeTags')))
    sessions?.kickBackfill?.()
    // Titles and working directories come from the host's own session list; a session it no longer knows still shows, as untitled.
    const known = new Map((await sessions?.list().catch(() => []) ?? []).map(s => [s.id, s] as const))
    const titles = await sessions?.titles(scopes.sessions.map(s => s.id)).catch(() => new Map<string, string>()) ?? new Map<string, string>()
    const out: ScopesResult = {
      sessions: scopes.sessions.map(s => {
        const workspaceRoot = s.workspaceRoot ?? known.get(s.id)?.cwd
        return { id: s.id, title: titles.get(s.id) ?? UNTITLED_SESSION, ...(workspaceRoot === undefined ? {} : { workspaceRoot }), count: s.count, lastAt: s.lastAt }
      }),
      workspaces: scopes.workspaces.map(w => ({ root: w.root, title: workspaceTitle(w.root), count: w.count, lastAt: w.lastAt })),
      noSession: scopes.noSession,
    }
    return json(res, 200, out)
  } catch (error) { return replyError(res, error) }
}

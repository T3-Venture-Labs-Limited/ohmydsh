// Keeps the store's scope honest while the page is open: titles/workspace follow the live session list (renames, cwd), and a hand-picked
// session that no longer exists falls back to following the chat.
import { useEffect } from 'react'
import { DELETED_CHAT, deriveScope, type SelectorHook, type SessionsLike, type WorkspacesLike } from './scope-resolve.js'
import { followChat, getState, refreshScope, useStudio } from './studio-store.js'

export function useScopeSync(useSessions: SelectorHook<SessionsLike>, useWorkspaces: SelectorHook<WorkspacesLike>): void {
  const byId = useSessions((s) => s.byId)
  const ids = useSessions((s) => s.ids)
  const phase = useSessions((s) => (s as { phase?: string }).phase)
  const workspaces = useWorkspaces((s) => s.items)
  const sessionId = useStudio((s) => s.scope.sessionId)
  const source = useStudio((s) => s.scope.source)

  useEffect(() => {
    if (sessionId === undefined) return
    const sessions: SessionsLike = { ...(ids === undefined ? {} : { ids }), ...(byId === undefined ? {} : { byId }) }
    const wsLike: WorkspacesLike = { ...(workspaces === undefined ? {} : { items: workspaces }) }
    if (byId?.[sessionId] === undefined) {
      // A picked session that vanished (archived, deleted): follow the chat again. A bridge session just has no titles yet.
      if (source === 'picked' && phase === 'ready') followChat((sid) => deriveScope(sid, sessions, wsLike))
      else if (phase === 'ready') {
        // The chat we follow no longer exists: say so instead of showing an id.
        const current = getState().scope
        refreshScope({ ...current, sessionTitle: DELETED_CHAT })
      }
      return
    }
    const current = getState().scope
    refreshScope({ source: current.source, sessionId, ...deriveScope(sessionId, sessions, wsLike) })
  }, [byId, ids, phase, workspaces, sessionId, source])
}

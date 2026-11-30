// The scope bridge: registered in `conversation.input.right` (a session-scoped seat mounted in every composer), it renders nothing and writes the
// chat the user is in to the store, so the Studio page (a global panel with no session binding) knows where to file generations.
// Nothing is cleared on unmount: leaving the chat for the Studio panel unmounts the composer, and the last value is exactly what we want.
import { useEffect } from 'react'
import { deriveScope, readStoredCurrentSession, type SelectorHook, type SessionsLike, type WorkspacesLike } from './scope-resolve.js'
import { bridgeStore, setBridgeSession } from './studio-store.js'

const none = ((select: (state: never) => unknown) => select({} as never)) as never

export interface ScopeBridgeProps { sessionId?: string | undefined; useSessions?: SelectorHook<SessionsLike> | undefined; useWorkspaces?: SelectorHook<WorkspacesLike> | undefined }

export function ScopeBridge({ sessionId, useSessions = none, useWorkspaces = none }: ScopeBridgeProps) {
  const byId = useSessions((s) => s.byId)
  const workspaces = useWorkspaces((s) => s.items)
  useEffect(() => {
    if (sessionId === undefined) return
    setBridgeSession(sessionId, deriveScope(sessionId, byId === undefined ? undefined : { byId }, workspaces === undefined ? undefined : { items: workspaces }))
  }, [sessionId, byId, workspaces])
  return null
}

/** First paint fallback: before any chat composer mounted (e.g. a reload straight onto the Studio panel), read DSH's persisted selection. */
export function seedBridgeFromStorage(): void {
  if (bridgeStore.get().sessionId !== undefined) return
  const id = readStoredCurrentSession()
  if (id !== undefined) setBridgeSession(id)
}

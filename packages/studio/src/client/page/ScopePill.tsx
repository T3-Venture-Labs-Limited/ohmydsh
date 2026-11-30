// "Where generations are filed": the pill shows the chat (and its workspace) new generations are attributed to; its popover lists the
// current chat, recent chats grouped by workspace, "No session", and "Follow the chat I came from" after a manual pick.
import { useMemo, useRef, useState } from 'react'
import { Popover } from './popover.js'
import { IconCheck, IconChat, IconChevron, IconNoSession } from './icons.js'
import { pt } from './i18n.js'
import { compactAgo, deriveScope, recentSessionGroups, type SelectorHook, type SessionsLike, type WorkspacesLike } from './scope-resolve.js'
import { bridgeStore, followChat, pickScope, useStudio } from './studio-store.js'
import { useStore } from '../workbench/store.js'

export interface HostHooks { useSessions: SelectorHook<SessionsLike>; useWorkspaces: SelectorHook<WorkspacesLike> }

export function ScopePill({ useSessions, useWorkspaces }: HostHooks) {
  const scope = useStudio((s) => s.scope)
  const bridgeId = useStore(bridgeStore, (s) => s.sessionId)
  const byId = useSessions((s) => s.byId)
  const ids = useSessions((s) => s.ids)
  const workspaces = useWorkspaces((s) => s.items)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  const sessions = useMemo<SessionsLike>(() => ({ ...(ids === undefined ? {} : { ids }), ...(byId === undefined ? {} : { byId }) }), [ids, byId])
  const wsLike = useMemo<WorkspacesLike>(() => ({ ...(workspaces === undefined ? {} : { items: workspaces }) }), [workspaces])
  const groups = useMemo(() => recentSessionGroups(sessions, wsLike, { currentId: scope.sessionId }), [sessions, wsLike, scope.sessionId])
  const bridgeTitle = bridgeId === undefined ? undefined : (deriveScope(bridgeId, sessions, wsLike).sessionTitle ?? bridgeId.slice(0, 8))

  const hasSession = scope.sessionId !== undefined
  const label = hasSession ? (scope.sessionTitle ?? `Session ${scope.sessionId!.slice(0, 8)}`) : scope.source === 'none' ? pt('scopeUnknown') : pt('scopeNone')
  const close = (returnFocus: boolean): void => { setOpen(false); if (returnFocus) trigger.current?.focus() }

  const pick = (id: string): void => {
    close(true)
    if (id === bridgeId) { followChat((sid) => deriveScope(sid, sessions, wsLike)); return }
    pickScope({ sessionId: id, ...deriveScope(id, sessions, wsLike) })
  }

  return (
    <span className="sv-anchor">
      <button
        ref={trigger}
        type="button"
        className={`sv-scope${open ? ' is-open' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={pt('scopeAria', { title: label })}
        title={hasSession && scope.workspaceRoot !== undefined ? scope.workspaceRoot : undefined}
        data-studio-scope=""
        onClick={() => { setOpen((v) => !v) }}
      >
        <span className={`sv-dot${hasSession ? '' : ' is-off'}`} aria-hidden="true" />
        <span className="sv-scope-title">{label}</span>
        {hasSession && scope.workspaceTitle !== undefined && <span className="sv-scope-ws">{scope.workspaceTitle}</span>}
        <IconChevron size={14} className="sv-caret" />
      </button>
      <Popover open={open} onClose={close} anchorRef={trigger} label={pt('scopeHead')} className="sv-pop sv-pop-scope">
        <div className="sv-pop-head">{pt('scopeHead')}</div>
        {scope.source === 'none' && <p className="sv-pop-hint">{pt('scopeUnknownSub')}</p>}
        {groups.length === 0 && <p className="sv-pop-hint">{pt('scopeNoSessions')}</p>}
        {groups.map((group) => (
          <div key={group.root} role="group" aria-label={group.title}>
            {groups.length > 1 && <div className="sv-pop-sub">{group.title}</div>}
            {group.sessions.map((session) => {
              const current = session.id === scope.sessionId
              return (
                <button key={session.id} type="button" className={`sv-menu-row${current ? ' is-current' : ''}`} aria-current={current ? 'true' : undefined} onClick={() => { pick(session.id) }}>
                  <span className="sv-menu-ico"><IconChat size={16} /></span>
                  <span className="sv-menu-main">
                    <span className="sv-menu-title">{session.title}</span>
                    <span className="sv-menu-sub">{[group.root === '' ? undefined : group.title, session.running ? pt('scopeRunning') : compactAgo(session.updatedAt)].filter((x) => x !== undefined && x !== '').join(' · ')}</span>
                  </span>
                  {current && <IconCheck size={16} className="sv-ok" />}
                </button>
              )
            })}
          </div>
        ))}
        <div className="sv-pop-sep" role="separator" />
        {scope.source === 'picked' && (
          <button type="button" className="sv-menu-row" disabled={bridgeId === undefined} onClick={() => { close(true); followChat((sid) => deriveScope(sid, sessions, wsLike)) }}>
            <span className="sv-menu-ico"><IconChat size={16} /></span>
            <span className="sv-menu-main">
              <span className="sv-menu-title">{pt('scopeFollow')}</span>
              <span className="sv-menu-sub">{bridgeTitle === undefined ? pt('scopeFollowNone') : pt('scopeFollowSub', { title: bridgeTitle })}</span>
            </span>
          </button>
        )}
        <button type="button" className={`sv-menu-row${scope.source !== 'none' && !hasSession ? ' is-current' : ''}`} aria-current={scope.source !== 'none' && !hasSession ? 'true' : undefined} onClick={() => { close(true); pickScope(undefined) }}>
          <span className="sv-menu-ico"><IconNoSession size={16} /></span>
          <span className="sv-menu-main">
            <span className="sv-menu-title">{pt('scopeNone')}</span>
            <span className="sv-menu-sub">{pt('scopeNoneSub')}</span>
          </span>
          {scope.source === 'picked' && !hasSession && <IconCheck size={16} className="sv-ok" />}
        </button>
      </Popover>
    </span>
  )
}

// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { installMemoryStorage } from './helpers.js'
import { createElement as h, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ScopeBridge, seedBridgeFromStorage } from '../../../src/client/page/scope-bridge.js'
import { bridgeStore, getState, pickScope, resetStudioStore } from '../../../src/client/page/studio-store.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const byId = { s1: { id: 's1', displayTitle: 'Chat one', cwd: '/w/a' } }
const useSessions = ((select: (s: unknown) => unknown) => select({ byId })) as never
const useWorkspaces = ((select: (s: unknown) => unknown) => select({ items: [{ path: '/w/a', title: 'alpha', sessionIds: ['s1'] }] })) as never

describe('scope bridge', () => {
  let host: HTMLDivElement
  let root: Root
  beforeEach(() => { installMemoryStorage(); resetStudioStore(); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host) })
  afterEach(() => { act(() => { root.unmount() }); host.remove() })

  it('renders nothing visible and writes the session with its titles to the store', () => {
    act(() => { root.render(h(ScopeBridge, { sessionId: 's1', useSessions, useWorkspaces })) })
    expect(host.innerHTML).toBe('')
    expect(getState().scope).toEqual({ source: 'bridge', sessionId: 's1', sessionTitle: 'Chat one', workspaceRoot: '/w/a', workspaceTitle: 'alpha' })
  })

  it('keeps the last chat after the composer unmounts and does not override a picked scope', () => {
    act(() => { root.render(h(ScopeBridge, { sessionId: 's1', useSessions, useWorkspaces })) })
    act(() => { root.render(null) })
    expect(bridgeStore.get().sessionId).toBe('s1')
    pickScope({ sessionId: 'other' })
    act(() => { root.render(h(ScopeBridge, { sessionId: 's1', useSessions, useWorkspaces })) })
    expect(getState().scope).toEqual({ source: 'picked', sessionId: 'other' })
  })

  it('works without the host hooks and without a session id', () => {
    act(() => { root.render(h(ScopeBridge, {})) })
    expect(getState().scope).toEqual({ source: 'none' })
    act(() => { root.render(h(ScopeBridge, { sessionId: 'bare' })) })
    expect(getState().scope).toEqual({ source: 'bridge', sessionId: 'bare' })
  })

  it('falls back to localStorage["dsh.sessions.current"] when no chat was seen, and never beats a live bridge value', () => {
    seedBridgeFromStorage()
    expect(getState().scope).toEqual({ source: 'none' })
    localStorage.setItem('dsh.sessions.current', JSON.stringify({ sessionId: 'stored' }))
    seedBridgeFromStorage()
    expect(getState().scope).toEqual({ source: 'bridge', sessionId: 'stored' })
    act(() => { root.render(h(ScopeBridge, { sessionId: 's1', useSessions, useWorkspaces })) })
    expect(getState().scope.sessionId).toBe('s1')
    seedBridgeFromStorage()
    expect(getState().scope.sessionId).toBe('s1')
  })
})

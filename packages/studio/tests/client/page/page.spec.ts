// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { createElement as h, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installMemoryStorage } from './helpers.js'
import { StudioPage } from '../../../src/client/page/StudioPage.js'
import { modeViews } from '../../../src/client/page/mode-registry.js'
import { getState, resetStudioStore, setBridgeSession } from '../../../src/client/page/studio-store.js'
import { liveStore } from '../../../src/client/workbench/live.js'
import type { JobView } from '../../../src/client/workbench/types.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const byId = {
  s1: { id: 's1', displayTitle: 'Spring campaign visuals', cwd: '/w/myah', updatedAt: Date.now() - 120_000 },
  s2: { id: 's2', displayTitle: 'Studio redesign', cwd: '/w/ohmydsh', updatedAt: Date.now() - 3_600_000 },
}
const sessions = { ids: ['s1', 's2'], byId, phase: 'ready' }
const workspaces = { items: [{ path: '/w/myah', title: 'myah', sessionIds: ['s1'] }, { path: '/w/ohmydsh', title: 'ohmydsh', sessionIds: ['s2'] }] }
const useSessions = ((select: (s: unknown) => unknown) => select(sessions)) as never
const useWorkspaces = ((select: (s: unknown) => unknown) => select(workspaces)) as never
const job = (over: Partial<JobView>): JobView => ({ id: 'j1', state: 'running', op: 'generate', modelId: 'grok-sub:grok-imagine', provider: 'grok-sub' as never, createdAt: 1, updatedAt: 2, assetIds: [], origin: 'ui', attempt: 1, ...over })

// The mode views registered by other teams (stage: image/video) would replace the placeholders this spec asserts on: take them out for the shell tests.
const registered = { ...modeViews }

describe('StudioPage', () => {
  let host: HTMLDivElement
  let root: Root
  const mount = (props: Record<string, unknown> = {}): void => { act(() => { root.render(h(StudioPage, { useSessions, useWorkspaces, openSettings: () => {}, ...props })) }) }
  const click = (el: Element | null | undefined): void => { act(() => { (el as HTMLElement).click() }) }
  const q = (sel: string): HTMLElement | null => document.querySelector<HTMLElement>(sel)

  beforeEach(() => {
    for (const k of Object.keys(modeViews)) delete modeViews[k as keyof typeof modeViews]
    installMemoryStorage(); resetStudioStore(); liveStore.set({ jobs: {}, connected: false, loaded: true }); location.hash = ''
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  })
  afterEach(() => { act(() => { root.unmount() }); host.remove(); vi.unstubAllGlobals(); for (const k of Object.keys(modeViews)) delete modeViews[k as keyof typeof modeViews]; Object.assign(modeViews, registered) })

  it('shows the placeholder for a mode without a view and the registered view once one is mounted in the registry', () => {
    mount()
    expect(host.querySelector('[data-placeholder-mode="image"]')).not.toBeNull()
    modeViews.image = ({ mode }) => h('div', { 'data-test-view': mode }, 'real view')
    act(() => { root.unmount() }); root = createRoot(host); mount()
    expect(host.querySelector('[data-test-view="image"]')?.textContent).toBe('real view')
    expect(host.querySelector('[data-placeholder-mode]')).toBeNull()
  })

  it('switches mode through the dock, mirrors it in the #hash, and clears the hash on unmount', () => {
    // The gallery view is registered by now: take it out so the dock test keeps checking the placeholder path.
    const galleryView = modeViews.gallery
    delete modeViews.gallery
    mount()
    click(host.querySelector('[data-mode="gallery"]'))
    expect(getState().mode).toBe('gallery')
    expect(location.hash).toBe('#dsh-studio=gallery')
    expect(host.querySelector('[data-placeholder-mode="gallery"]')).not.toBeNull()
    expect(host.querySelector('#sv-outlet')?.getAttribute('aria-labelledby')).toBe('sv-dock-gallery')
    act(() => { root.unmount() }); root = createRoot(host)
    expect(location.hash).toBe('')
    if (galleryView !== undefined) modeViews.gallery = galleryView
  })

  it('opens on the mode named in the hash', () => {
    location.hash = '#dsh-studio=video'
    mount()
    expect(getState().mode).toBe('video')
  })

  it('scope pill: shows the chat and workspace from the bridge; "This session" is unavailable without one', () => {
    mount()
    expect(host.querySelector('[data-studio-scope]')?.textContent).toBe('No chat yet')
    act(() => { setBridgeSession('s1') })
    const pill = host.querySelector('[data-studio-scope]')!
    expect(pill.textContent).toBe('Spring campaign visuals myah')
  })

  it('scope popover: lists recent chats by workspace, picks one, "No session", and follows the chat again', () => {
    mount()
    act(() => { setBridgeSession('s1') })
    click(host.querySelector('[data-studio-scope]'))
    const pop = q('.sv-pop-scope')!
    expect(pop.textContent).toContain('File new generations in')
    expect(pop.textContent).toContain('Studio redesign')
    expect([...pop.querySelectorAll('.sv-pop-sub')].map((n) => n.textContent)).toEqual(['myah', 'ohmydsh'])
    expect(pop.querySelector('[aria-current="true"]')?.textContent).toContain('Spring campaign visuals')
    expect(pop.textContent).not.toContain('Follow the chat I came from')
    click([...pop.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Studio redesign')))
    expect(getState().scope).toMatchObject({ source: 'picked', sessionId: 's2', sessionTitle: 'Studio redesign', workspaceTitle: 'ohmydsh' })
    expect(q('.sv-pop-scope')).toBeNull()
    click(host.querySelector('[data-studio-scope]'))
    expect(q('.sv-pop-scope')!.textContent).toContain('Follow the chat I came from')
    click([...q('.sv-pop-scope')!.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Follow the chat')))
    expect(getState().scope).toMatchObject({ source: 'bridge', sessionId: 's1' })
    click(host.querySelector('[data-studio-scope]'))
    click([...q('.sv-pop-scope')!.querySelectorAll('button')].find((b) => b.textContent?.startsWith('No session')))
    expect(getState().scope).toEqual({ source: 'picked' })
    expect(host.querySelector('[data-studio-scope]')?.textContent).toBe('No session')
  })

  it('scope popover: shows per-chat, per-workspace and "No session" counts from /scopes', async () => {
    const scopes = { sessions: [{ id: 's1', title: 'x', count: 12, lastAt: 1 }], workspaces: [{ root: '/w/myah', title: 'myah', count: 52, lastAt: 1 }], noSession: 4 }
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(scopes)) })))
    mount()
    act(() => { setBridgeSession('s1') })
    click(host.querySelector('[data-studio-scope]'))
    await act(async () => { await Promise.resolve(); await Promise.resolve() })
    const pop = q('.sv-pop-scope')!
    expect([...pop.querySelectorAll('.sv-menu-count')].map((n) => n.textContent)).toEqual(['52', '12', '4'])
  })

  it('a followed chat that no longer exists reads "Deleted chat"', () => {
    mount()
    act(() => { setBridgeSession('gone-session') })
    expect(host.querySelector('[data-studio-scope]')?.textContent).toBe('Deleted chat')
  })

  it('Escape closes the scope popover', () => {
    mount()
    click(host.querySelector('[data-studio-scope]'))
    expect(q('.sv-pop-scope')).not.toBeNull()
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
    expect(q('.sv-pop-scope')).toBeNull()
  })

  it('jobs indicator: idle label, then spinner + "N running", popover groups with progress and cancel', () => {
    mount()
    expect(host.querySelector('[data-studio-jobs]')?.textContent).toBe('Jobs')
    act(() => { liveStore.set({ jobs: { a: job({ id: 'a', progress: 0.62 }), b: job({ id: 'b', state: 'queued', op: 'restyle', modelId: 'x:wan' }), c: job({ id: 'c', state: 'succeeded', assetIds: ['asset1'], updatedAt: 5 }) }, connected: true, loaded: true }) })
    const trigger = host.querySelector('[data-studio-jobs]')!
    expect(trigger.textContent).toBe('2 running')
    expect(trigger.className).toContain('is-busy')
    click(trigger)
    const pop = q('.sv-pop-jobs')!
    expect(pop.textContent).toContain('Running · 1')
    expect(pop.textContent).toContain('Generating · 62%')
    expect(pop.textContent).toContain('Queued')
    expect(pop.textContent).toContain('Finished')
    expect(pop.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('62')
    expect(pop.querySelectorAll('[aria-label^="Cancel"]')).toHaveLength(2)
    // The link to a finished result puts it on the stage of its mode.
    click(pop.querySelector('button[title="Show result"]'))
    expect(getState().mode).toBe('image')
    expect(getState().stage.image).toEqual({ jobIds: ['c'], assetIds: ['asset1'] })
    expect(q('.sv-pop-jobs')).toBeNull()
  })

  it('settings gear calls openSettings, and is disabled without it', () => {
    const open = vi.fn()
    mount({ openSettings: open })
    click(host.querySelector('[data-studio-settings]'))
    expect(open).toHaveBeenCalledOnce()
    mount({ openSettings: undefined })
    expect((host.querySelector('[data-studio-settings]') as HTMLButtonElement).disabled).toBe(true)
  })
})

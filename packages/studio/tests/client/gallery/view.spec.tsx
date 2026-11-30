// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { createElement as h, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installMemoryStorage } from '../page/helpers.js'
import { GalleryView } from '../../../src/client/gallery/GalleryView.js'
import { localFilters } from '../../../src/client/gallery/GalleryView.js'
import { clearDetailCache } from '../../../src/client/gallery/DetailView.js'
import { resetSeenModels } from '../../../src/client/gallery/data.js'
import { closeDetail, getState, openDetail, resetStudioStore, setBridgeSession, type Scope } from '../../../src/client/page/studio-store.js'
import { studioBus } from '../../../src/client/studio-bus.js'
import { setShowHelpers } from '../../../src/client/gallery/helpers.js'
import { assetCache } from '../../../src/client/workbench/gallery-data.js'
import { liveStore } from '../../../src/client/workbench/live.js'
import { installHost, installLayout, makeAssets, NOW, type FakeHost } from './helpers.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)) }

describe('GalleryView', () => {
  let host: HTMLDivElement
  let root: Root
  let restoreLayout: () => void
  let fake: FakeHost
  const scope = (): Scope => getState().scope
  const mount = async (): Promise<void> => { await act(async () => { root.render(h(GalleryView, { mode: 'gallery', scope: scope() })); await settle() }) }
  const rerender = async (): Promise<void> => { await act(async () => { root.render(h(GalleryView, { mode: 'gallery', scope: scope() })); await settle() }) }
  const run = async (fn: () => void): Promise<void> => { await act(async () => { fn(); await settle() }) }
  const q = (sel: string): HTMLElement | null => document.querySelector<HTMLElement>(sel)
  const qa = (sel: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(sel)]
  const tile = (i: number): HTMLElement => qa('.svgal-t')[i]!
  const click = (el: Element | null | undefined, init: MouseEventInit = {}): void => { (el as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init })) }
  const key = (target: Element | Document, k: string, init: KeyboardEventInit = {}): void => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init })) }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW) // "Today" / "Yesterday" must not depend on the real clock
    installMemoryStorage(); resetStudioStore(); clearDetailCache(); resetSeenModels()
    assetCache.set({}); localFilters.set({ tag: '', collection: '', noSession: false, pin: undefined })
    liveStore.set({ jobs: {}, connected: false, loaded: true })
    restoreLayout = installLayout(1000, 800)
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  })
  afterEach(() => { act(() => { root.unmount() }); host.remove(); restoreLayout(); vi.unstubAllGlobals(); vi.useRealTimers(); document.head.querySelectorAll('style').forEach((s) => s.remove()); studioBus.setChatOpener(undefined) })

  it('renders a window of a long list: day headers with counts, not every tile', async () => {
    fake = installHost(makeAssets(400, () => ({ sessionId: 's1' }))); await mount()
    const heads = qa('.svgal-day-t').map((n) => n.textContent)
    expect(heads[0]).toBe('Today')
    expect(qa('.svgal-day-n')[0]!.textContent).toBe('12 items')
    expect(qa('.svgal-t').length).toBeGreaterThan(5)
    expect(qa('.svgal-t').length).toBeLessThan(60)
    expect(q('.svgal-scroll')!.getAttribute('aria-label')).toBe('Gallery')
    // skeleton is gone once loaded; the first page was requested with the cursor-free query
    expect(q('.svgal-skel')).toBeNull()
    expect(fake.assetsCalls[0]!.get('limit')).toBe('60')
  })

  it('scope segments show counts from /scopes and are disabled without a chat; picking one queries session / workspace', async () => {
    fake = installHost(makeAssets(40, () => ({ sessionId: 's1', workspaceRoot: '/w/myah' }))); await mount()
    expect(q('#svgal-scope-all')!.textContent).toContain('15')
    expect((q('#svgal-scope-session') as HTMLButtonElement).disabled).toBe(true)
    expect((q('#svgal-scope-workspace') as HTMLButtonElement).disabled).toBe(true)
    expect(q('#svgal-scope-session')!.getAttribute('title')).toMatch(/Open a chat/)
    await run(() => { setBridgeSession('s1', { sessionTitle: 'Spring', workspaceRoot: '/w/myah', workspaceTitle: 'myah' }) }); await rerender()
    expect(q('#svgal-scope-session')!.textContent).toContain('12')
    expect(q('#svgal-scope-workspace')!.textContent).toContain('52')
    await run(() => { click(q('#svgal-scope-session')) }); await rerender()
    expect(getState().gallery.scope).toBe('session')
    expect(fake.assetsCalls.at(-1)!.get('session')).toBe('s1')
    await run(() => { click(q('#svgal-scope-workspace')) }); await rerender()
    expect(fake.assetsCalls.at(-1)!.get('workspace')).toBe('/w/myah')
    expect(fake.assetsCalls.at(-1)!.get('session')).toBeNull()
    await run(() => { click(q('#svgal-scope-all')) }); await rerender()
    expect(fake.assetsCalls.at(-1)!.get('workspace')).toBeNull()
  })

  it('"No session" picked: both scoped segments are disabled with that reason', async () => {
    fake = installHost(makeAssets(10)); await run(() => { resetStudioStore({ ...getState(), scope: { source: 'picked' } }) }); await mount()
    expect(q('#svgal-scope-session')!.getAttribute('title')).toMatch(/No session/)
    expect((q('#svgal-scope-workspace') as HTMLButtonElement).disabled).toBe(true)
  })

  it('kind chips, favourites and search go through the store and the server query', async () => {
    fake = installHost(makeAssets(10)); await mount()
    await run(() => { click(qa('.svgal-chips button')[2]) }); await rerender()
    expect(getState().gallery.kind).toBe('video'); expect(fake.assetsCalls.at(-1)!.get('kind')).toBe('video')
    const input = q('[data-gallery-search]') as HTMLInputElement
    await act(async () => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; set.call(input, 'deer'); input.dispatchEvent(new Event('input', { bubbles: true })) })
    expect(getState().gallery.q).toBeUndefined() // debounced
    await act(async () => { await new Promise((r) => setTimeout(r, 320)) })
    expect(getState().gallery.q).toBe('deer')
    await rerender()
    expect(fake.assetsCalls.at(-1)!.get('q')).toBe('deer')
    await run(() => { click(qa('.svgal-bar button').find((b) => b.textContent === 'Favourites')) }); await rerender()
    expect(fake.assetsCalls.at(-1)!.get('favorite')).toBe('1')
  })

  it('select mode: checkbox picks, shift-click picks the range, the bar appears, Esc clears, Delete confirms then deletes', async () => {
    fake = installHost(makeAssets(30)); await mount()
    expect(q('[data-gallery-selectbar]')).toBeNull()
    await run(() => { click(tile(0).querySelector('.svgal-chk')) })
    expect(q('[data-gallery-selectbar]')!.textContent).toContain('1 selected')
    expect(q('.svgal')!.hasAttribute('data-selecting')).toBe(true)
    await run(() => { click(tile(3).querySelector('.svgal-chk'), { shiftKey: true }) })
    expect(q('.svgal-select-n')!.textContent).toBe('4 selected')
    // in select mode a click on the tile toggles instead of opening
    await run(() => { click(tile(5).querySelector('.svgal-open')) })
    expect(q('.svgal-select-n')!.textContent).toBe('5 selected'); expect(getState().detail).toBeUndefined()
    // ctrl-click toggles
    await run(() => { click(tile(5).querySelector('.svgal-open'), { ctrlKey: true }) })
    expect(q('.svgal-select-n')!.textContent).toBe('4 selected')
    // the bar offers the actions of the brief
    const actions = qa('[data-select-action]').map((n) => n.dataset['selectAction'])
    expect(actions).toEqual(['zip', 'edit', 'video', 'enhance', 'hyperframes', 'collection', 'more', 'delete', 'clear'])
    await run(() => { key(document, 'Escape') })
    expect(q('[data-gallery-selectbar]')).toBeNull()
    await run(() => { click(tile(0).querySelector('.svgal-chk')); click(tile(1).querySelector('.svgal-chk')) })
    await run(() => { key(document, 'Delete') })
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain('Delete 2 item(s)?')
    await run(() => { click(dialog.querySelector('[data-confirm]')) })
    expect(fake.deleted).toHaveLength(2)
    expect(q('[data-gallery-selectbar]')).toBeNull()
  })

  it('selecting all in a day header', async () => {
    fake = installHost(makeAssets(30)); await mount()
    await run(() => { click(qa('.svgal-day-chk')[0]) })
    expect(q('.svgal-select-n')!.textContent).toBe('12 selected')
    await run(() => { click(qa('.svgal-day-chk')[0]) })
    expect(q('[data-gallery-selectbar]')).toBeNull()
  })

  it('quick actions send the asset to a mode through the store', async () => {
    fake = installHost(makeAssets(5)); await mount()
    await run(() => { click(tile(0).querySelector('.svgal-qbtn[aria-label="Edit"]')) })
    expect(getState().mode).toBe('edit')
    expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'a0000' }])
  })

  it('keyboard: / focuses search, arrows move focus, Enter opens the detail, Space selects', async () => {
    fake = installHost(makeAssets(30)); await mount()
    await run(() => { key(document.body, '/') })
    expect(document.activeElement).toBe(q('[data-gallery-search]'))
    ;(document.activeElement as HTMLElement).blur()
    const first = tile(0).querySelector<HTMLElement>('.svgal-open')!
    await act(async () => { first.focus(); await settle() })
    await run(() => { key(first, 'ArrowRight') })
    expect(document.activeElement).toBe(tile(1).querySelector('.svgal-open'))
    await run(() => { key(document.activeElement!, 'ArrowLeft') })
    expect(document.activeElement).toBe(tile(0).querySelector('.svgal-open'))
    await run(() => { key(document.activeElement!, ' ') })
    expect(q('.svgal-select-n')!.textContent).toBe('1 selected')
    await run(() => { key(document.activeElement!, 'Enter') })
    expect(getState().detail).toEqual({ assetId: 'a0000' })
  })

  it('empty states per filter: this session → button back to All sessions; no matches → clear filters', async () => {
    fake = installHost(makeAssets(10)); await mount()
    await run(() => { setBridgeSession('s1', { workspaceRoot: '/w/myah' }) }); await rerender()
    await run(() => { click(q('#svgal-scope-session')) }); await rerender()
    expect(q('[data-gallery-empty="session"]')!.textContent).toContain('Nothing in this session yet')
    await run(() => { click(q('[data-gallery-show-all]')) }); await rerender()
    expect(getState().gallery.scope).toBe('all'); expect(q('[data-gallery-empty]')).toBeNull(); expect(qa('.svgal-t').length).toBeGreaterThan(0)
    await run(() => { click(qa('.svgal-chips button')[2]) }); await rerender()
    expect(q('[data-gallery-empty="matches"]')!.textContent).toContain('Nothing matches these filters')
  })

  it('error state with a retry', async () => {
    fake = installHost(makeAssets(10), { failAssets: true }); await mount()
    expect(q('[data-gallery-error]')!.textContent).toContain('boom')
    fake = installHost(makeAssets(10))
    await run(() => { click(q('[data-gallery-error] button')) })
    expect(q('[data-gallery-error]')).toBeNull(); expect(qa('.svgal-t').length).toBeGreaterThan(0)
  })

  describe('detail view', () => {
    it('opens on click, shows "n of total", walks with ←/→, Esc returns to the grid and keeps its scroll position', async () => {
      fake = installHost(makeAssets(400)); await mount()
      const scroller = q('.svgal-scroll')!
      scroller.scrollTop = 700
      await run(() => { scroller.dispatchEvent(new Event('scroll')) })
      const visible = qa('.svgal-t')
      const target = visible[Math.floor(visible.length / 2)]!
      const id = target.dataset['assetId']!
      await run(() => { click(target.querySelector('.svgal-open')) })
      expect(getState().detail).toEqual({ assetId: id })
      const idx = fake.assets.findIndex((a) => a.id === id)
      expect(q('[data-gallery-count]')!.textContent).toBe(`${String(idx + 1)} of 400`)
      expect(q('[data-gallery-prompt]')!.textContent).toBe(`prompt ${String(idx)}`)
      await run(() => { key(document, 'ArrowRight') })
      expect(getState().detail!.assetId).toBe(fake.assets[idx + 1]!.id)
      expect(q('[data-gallery-count]')!.textContent).toBe(`${String(idx + 2)} of 400`)
      await run(() => { key(document, 'ArrowLeft') }); await run(() => { key(document, 'ArrowLeft') })
      expect(getState().detail!.assetId).toBe(fake.assets[idx - 1]!.id)
      await run(() => { key(document, 'Escape') })
      expect(getState().detail).toBeUndefined()
      expect(q('[data-gallery-detail]')).toBeNull()
      expect(q('.svgal-scroll')!.scrollTop).toBe(700)
    })

    it('shows the info panel fields: prompt, model · provider, size · ratio, seed, params, created · cost', async () => {
      const a = makeAssets(3, () => ({ width: 1280, height: 1600, seed: 482913, params: { image_size: '2K', thinking: 'high', n: 1 }, costUsd: 0.13, sessionId: 's1', workspaceRoot: '/w/myah' }))
      fake = installHost(a, { chat: { s1: { id: 's1', title: 'Spring campaign visuals' } } })
      studioBus.setChatOpener(() => undefined)
      await mount(); await run(() => { openDetail('a0001') })
      const fields = q('[data-gallery-fields]')!.textContent!
      expect(fields).toContain('Nano Banana')
      expect(fields).toContain('Google')
      expect(fields).toContain('1280 × 1600 · 4:5')
      expect(fields).toContain('482913')
      expect(fields).toContain('2K · thinking: high')
      expect(fields).toMatch(/Today, \d\d:\d\d · \$0\.13/)
      expect(q('[data-session-title]')!.textContent).toBe('Spring campaign visuals')
      const open = [...q('[data-gallery-session]')!.querySelectorAll('button')].find((b) => b.textContent === 'Open chat') as HTMLButtonElement
      expect(open.disabled).toBe(false)
      expect(q('[data-gallery-workspace]')!.textContent).toContain('myah')
      expect(q('[data-gallery-workspace]')!.textContent).toContain('/w/myah')
      expect(q('[data-gallery-actions]')!.textContent).toContain('Reuse settings')
      expect(q('[data-gallery-actions]')!.textContent).toContain('Send to Video')
    })

    it('a chat that no longer exists reads "Deleted chat" (Open chat disabled); an asset without a session reads "No session"', async () => {
      const a = makeAssets(3, (i) => (i === 0 ? { sessionId: 'gone' } : {}))
      fake = installHost(a, { chat: { gone: { id: 'gone' } } })
      studioBus.setChatOpener(() => undefined)
      await mount(); await run(() => { openDetail('a0000') })
      expect(q('[data-session-title]')!.textContent).toBe('Deleted chat')
      expect(([...q('[data-gallery-session]')!.querySelectorAll('button')].find((b) => b.textContent === 'Open chat') as HTMLButtonElement).disabled).toBe(true)
      await run(() => { key(document, 'ArrowRight') })
      expect(q('[data-session-title]')!.textContent).toBe('No session')
      expect(q('[data-gallery-session]')!.textContent).toContain('Not filed under a chat')
      expect(q('[data-gallery-workspace]')!.textContent).toContain('No workspace known')
    })

    it('Workspace "Filter" pins that workspace for the grid; when it is the scope\'s workspace it sets the scope filter instead', async () => {
      const a = makeAssets(6, () => ({ sessionId: 's9', workspaceRoot: '/w/other' }))
      fake = installHost(a, { chat: { s9: { id: 's9', title: 'Other chat' } } })
      await mount(); await run(() => { openDetail('a0000') })
      await run(() => { click([...q('[data-gallery-workspace]')!.querySelectorAll('button')].find((b) => b.textContent === 'Filter')) }); await rerender()
      expect(getState().detail).toBeUndefined()
      expect(localFilters.get().pin).toEqual({ root: '/w/other', title: 'other' })
      expect(fake.assetsCalls.at(-1)!.get('workspace')).toBe('/w/other')
      expect(q('.svgal-chip--active')!.textContent).toContain('Workspace: other')
      await run(() => { setBridgeSession('s9', { workspaceRoot: '/w/other' }); openDetail('a0000') }); await rerender()
      localFilters.set((s) => ({ ...s, pin: undefined }))
      await run(() => { click([...q('[data-gallery-workspace]')!.querySelectorAll('button')].find((b) => b.textContent === 'Filter')) }); await rerender()
      expect(getState().gallery.scope).toBe('workspace'); expect(localFilters.get().pin).toBeUndefined()
    })

    it('Delete asks first, then removes the asset and lands on the next one', async () => {
      fake = installHost(makeAssets(6)); await mount(); await run(() => { openDetail('a0001') })
      await run(() => { click([...q('.svgal-info-foot')!.querySelectorAll('button')].find((b) => b.textContent === 'Delete')) })
      expect(document.querySelector('[role="dialog"]')!.textContent).toContain('Delete this item?')
      expect(fake.deleted).toEqual([])
      await run(() => { click(document.querySelector('[role="dialog"] [data-confirm]')) })
      expect(fake.deleted).toEqual(['a0001'])
      expect(getState().detail!.assetId).toBe('a0002')
    })

    it('Reuse settings loads the draft and leaves the detail view', async () => {
      const a = makeAssets(2, () => ({ op: 'generate', prompt: 'a fawn', params: { image_size: '2K' } }))
      fake = installHost(a); await mount(); await run(() => { openDetail('a0000') })
      await run(() => { click([...q('[data-gallery-actions]')!.querySelectorAll('button')].find((b) => b.textContent === 'Reuse settings')) })
      expect(getState().mode).toBe('image'); expect(getState().drafts.image.prompt).toBe('a fawn'); expect(getState().detail).toBeUndefined()
    })
  })
})

describe('GalleryView helper images', () => {
  let host: HTMLDivElement
  let root: Root
  let restoreLayout: () => void
  beforeEach(() => {
    installMemoryStorage(); resetStudioStore(); clearDetailCache(); resetSeenModels(); setShowHelpers(false)
    assetCache.set({}); localFilters.set({ tag: '', collection: '', noSession: false, pin: undefined })
    liveStore.set({ jobs: {}, connected: false, loaded: true })
    restoreLayout = installLayout(1000, 800)
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  })
  afterEach(() => { act(() => { root.unmount() }); host.remove(); restoreLayout(); vi.unstubAllGlobals(); document.head.querySelectorAll('style').forEach((s) => s.remove()) })

  it('hides mask / outpaint assets by default; the ⋯ menu "Show helper images" lists them and the choice persists', async () => {
    installHost(makeAssets(10, (i) => ({ tags: i < 3 ? ['mask'] : [] })))
    await act(async () => { root.render(h(GalleryView, { mode: 'gallery', scope: getState().scope })); await settle() })
    expect(document.querySelectorAll('.svgal-t')).toHaveLength(7)
    await act(async () => { (document.querySelector('[data-gallery-more]') as HTMLElement).click(); await settle() })
    const row = [...document.querySelectorAll<HTMLElement>('[role=menuitemcheckbox]')].find((n) => n.textContent?.includes('Show helper images'))!
    expect(row.getAttribute('aria-checked')).toBe('false')
    await act(async () => { row.click(); await settle() })
    expect(document.querySelectorAll('.svgal-t')).toHaveLength(10)
    expect(localStorage.getItem('dsh-studio.v2.helpers')).toBe('1')
    setShowHelpers(false)
  })
})
void closeDetail

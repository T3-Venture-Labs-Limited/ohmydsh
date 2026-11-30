// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { createElement as h, act, type ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyLive, mergePage, useGalleryList, type GalleryList } from '../../../src/client/gallery/data.js'
import { matches } from '../../../src/client/workbench/gallery-data.js'
import { configureLive, liveStore, retainLive } from '../../../src/client/workbench/live.js'
import { NOW, installHost, makeAssets } from './helpers.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('pure list reducers', () => {
  const items = makeAssets(5)
  it('mergePage replaces or appends without duplicates', () => {
    const a = mergePage({ items: [], total: 0 }, { items: items.slice(0, 3), total: 5 }, true)
    expect(a.items).toHaveLength(3)
    const b = mergePage(a, { items: items.slice(2, 5), total: 5 }, false)
    expect(b.items.map((i) => i.id)).toEqual(items.map((i) => i.id))
  })
  it('applyLive inserts a matching new asset by time, ignores a non-matching one, replaces and removes known ones', () => {
    const slice = { items: items.slice(), total: 5 }
    const fresh = { ...items[0]!, id: 'new', createdAt: items[0]!.createdAt + 5000, sessionId: 's1' }
    const inserted = applyLive(slice, fresh, { sort: 'newest', session: 's1' })
    expect(inserted.items[0]!.id).toBe('new'); expect(inserted.total).toBe(6)
    expect(applyLive(slice, fresh, { sort: 'newest', session: 's2' })).toBe(slice)
    expect(applyLive(slice, fresh, { sort: 'oldest' })).toBe(slice)
    expect(applyLive(slice, fresh, { sort: 'newest', q: 'x' })).toBe(slice)
    expect(applyLive(slice, { ...fresh, kind: 'video' }, { sort: 'newest', kind: 'image' })).toBe(slice)
    const fav = applyLive(slice, { ...items[1]!, favorite: true }, { sort: 'newest' })
    expect(fav.items[1]!.favorite).toBe(true); expect(fav.total).toBe(5)
    expect(applyLive(slice, { ...items[1]!, favorite: false }, { sort: 'newest', favorite: true }).items).toHaveLength(4)
    expect(applyLive(slice, { ...items[1]!, deletedAt: 1 }, { sort: 'newest' }).items).toHaveLength(4)
  })
  it('applyLive keeps a pushed mask out of the list while helpers are hidden, and lists it otherwise', () => {
    const slice = { items: items.slice(), total: 5 }
    const mask = { ...items[0]!, id: 'm1', createdAt: items[0]!.createdAt + 5000, tags: ['mask'] }
    expect(applyLive(slice, mask, { sort: 'newest', excludeTags: ['mask', 'outpaint'] })).toBe(slice)
    expect(applyLive(slice, mask, { sort: 'newest' }).items[0]!.id).toBe('m1')
  })
  it('live matching follows the scope filters (session, workspace, noSession)', () => {
    const a = { ...items[0]!, sessionId: 's1', workspaceRoot: '/w/myah' }
    expect(matches(a, { session: 's1' })).toBe(true)
    expect(matches(a, { session: 's2' })).toBe(false)
    expect(matches(a, { workspace: '/w/myah/' })).toBe(true)
    expect(matches(a, { workspace: '/w/other' })).toBe(false)
    expect(matches(a, { noSession: true })).toBe(false)
    expect(matches({ ...a, sessionId: undefined }, { noSession: true })).toBe(true)
  })
})

describe('useGalleryList: cursor paging', () => {
  let host: HTMLDivElement
  let root: Root
  let last: GalleryList
  const Probe = ({ query, hide }: { query: Parameters<typeof useGalleryList>[0]; hide?: boolean }): ReactElement | null => { last = useGalleryList(query, true, hide === true); return null }
  const render = async (query: Parameters<typeof useGalleryList>[0], hide = false): Promise<void> => { await act(async () => { root.render(h(Probe, { query, hide })); await settle() }) }
  const settle = async (): Promise<void> => { for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 0)) }
  const run = async (fn: () => void): Promise<void> => { await act(async () => { fn(); await settle() }) }
  beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); liveStore.set({ jobs: {}, connected: false, loaded: true }) })
  afterEach(() => { act(() => { root.unmount() }); host.remove(); vi.unstubAllGlobals() })

  it('walks pages with before / nextBefore (never offset) and stops at the end', async () => {
    const fake = installHost(makeAssets(150))
    await render({ sort: 'newest' })
    expect(last.items).toHaveLength(60); expect(last.total).toBe(150); expect(last.hasMore).toBe(true)
    expect(fake.assetsCalls[0]!.get('before')).toBeNull()
    expect(fake.assetsCalls[0]!.get('offset')).toBeNull()
    await run(() => { last.more() })
    expect(last.items).toHaveLength(120)
    expect(fake.assetsCalls[1]!.get('before')).toBe(`${String(last.items[60]!.createdAt)}:${last.items[60]!.id}`)
    await run(() => { last.more() })
    expect(last.items).toHaveLength(150); expect(last.hasMore).toBe(false)
    const before = fake.assetsCalls.length
    await run(() => { last.more() })
    expect(fake.assetsCalls.length).toBe(before)
    expect(new Set(last.items.map((i) => i.id)).size).toBe(150)
  })

  it('helper images (mask / outpaint tags) are excluded by the host (excludeTags) so pages and total agree, until they are asked for', async () => {
    const fake = installHost(makeAssets(30, (i) => ({ tags: i % 5 === 0 ? ['mask'] : i % 7 === 0 ? ['outpaint'] : [] })))
    await render({ sort: 'newest' }, true)
    expect(last.items.every((i) => !i.tags.includes('mask') && !i.tags.includes('outpaint'))).toBe(true)
    expect(fake.assetsCalls[0]!.get('excludeTags')).toBe('mask,outpaint')
    expect(last.items).toHaveLength(20); expect(last.total).toBe(20)
    await render({ sort: 'newest' }, false)
    expect(fake.assetsCalls.at(-1)!.get('excludeTags')).toBeNull()
    expect(last.items).toHaveLength(30); expect(last.total).toBe(30)
  })

  it('a new query resets the list; a pushed asset that matches lands first, one that does not is ignored', async () => {
    const all = makeAssets(30, (i) => ({ sessionId: i % 2 === 0 ? 's1' : 's2' }))
    installHost(all)
    const gens: { push: (item: unknown) => void }[] = []
    configureLive((signal) => {
      const items: unknown[] = []; let wake: (() => void) | undefined
      gens.push({ push: (item) => { items.push(item); wake?.() } })
      signal.addEventListener('abort', () => wake?.(), { once: true })
      return { [Symbol.asyncIterator]: async function* () { while (!signal.aborted) { if (items.length > 0) { yield items.shift(); continue } await new Promise<void>((r) => { wake = r }) } } }
    }, { host: {}, doc: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} } as never })
    const release = retainLive()
    await render({ sort: 'newest' })
    expect(last.items).toHaveLength(30)
    await render({ sort: 'newest', session: 's1' })
    expect(last.items).toHaveLength(15)
    const fresh = { ...all[0]!, id: 'pushed', createdAt: NOW + 1000, sessionId: 's1', workspaceRoot: '/w/myah' }
    await run(() => { gens[0]!.push({ event: 'asset', data: fresh }) })
    expect(last.items[0]!.id).toBe('pushed'); expect(last.total).toBe(16)
    await run(() => { gens[0]!.push({ event: 'asset', data: { ...fresh, id: 'other', sessionId: 's2' } }) })
    expect(last.items.some((i) => i.id === 'other')).toBe(false)
    release(); configureLive(undefined)
  })
})

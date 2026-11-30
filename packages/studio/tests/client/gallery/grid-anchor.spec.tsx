// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { createElement as h, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installMemoryStorage } from '../page/helpers.js'
import { JustifiedGrid, type JustifiedGridProps } from '../../../src/client/gallery/JustifiedGrid.js'
import { locate, layoutSections, GAP } from '../../../src/client/gallery/layout.js'
import type { AssetRecord } from '../../../src/client/workbench/types.js'
import { installLayout, makeAssets, NOW } from './helpers.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('JustifiedGrid scroll anchoring', () => {
  let host: HTMLDivElement
  let root: Root
  let restore: () => void
  const props = (items: AssetRecord[]): JustifiedGridProps => ({
    items, target: 200, selected: new Set(), selecting: false, loading: false, loadingMore: false, hasMore: false, now: NOW,
    onMore: () => undefined, onOpen: () => undefined, onSelect: () => undefined, onSelectDay: () => undefined, onFav: () => undefined, onQuick: () => undefined, resetKey: 'k',
  })
  const render = async (items: AssetRecord[]): Promise<void> => { await act(async () => { root.render(h(JustifiedGrid, props(items))) }) }
  const scroller = (): HTMLElement => document.querySelector<HTMLElement>('.svgal-scroll')!

  beforeEach(() => {
    installMemoryStorage()
    vi.stubGlobal('ResizeObserver', class { observe(): void { /* no-op */ } disconnect(): void { /* no-op */ } })
    restore = installLayout(1000, 600)
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  })
  afterEach(() => { act(() => { root.unmount() }); host.remove(); restore(); vi.unstubAllGlobals() })

  it('keeps the tile in view when a new asset lands above it', async () => {
    const items = makeAssets(60)
    await render(items)
    const el = scroller()
    el.scrollTop = 900
    await act(async () => { el.dispatchEvent(new Event('scroll')) })
    const width = 1000 - 48 // the scroller's padding does not exist in jsdom; the grid measures clientWidth
    void width
    const before = locate(layoutSections(items, 1000, 200, GAP))
    const anchorTile = [...before.entries()].find(([, at]) => at.top + at.height > 900 + 44)![0]
    const topBefore = before.get(anchorTile)!.top - 900
    const fresh = { ...makeAssets(1)[0]!, id: 'fresh', createdAt: NOW + 5000 }
    await render([fresh, ...items])
    const after = locate(layoutSections([fresh, ...items], 1000, 200, GAP))
    expect(el.scrollTop).toBe(900 + (after.get(anchorTile)!.top - before.get(anchorTile)!.top))
    expect(after.get(anchorTile)!.top - el.scrollTop).toBe(topBefore)
  })

  it('does not move the view when it sits at the very top (the new asset shows up)', async () => {
    const items = makeAssets(60)
    await render(items)
    const fresh = { ...makeAssets(1)[0]!, id: 'fresh', createdAt: NOW + 5000 }
    await render([fresh, ...items])
    expect(scroller().scrollTop).toBe(0)
  })
})

// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { createElement as h, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SelectBar, selectTier } from '../../../src/client/gallery/SelectBar.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('selectTier', () => {
  it('shows everything when the width is unknown and collapses as the room shrinks', () => {
    expect(selectTier(0)).toBe(0)
    expect(selectTier(1400)).toBe(0)
    expect(selectTier(1000)).toBe(1)
    expect(selectTier(700)).toBe(2)
    expect(selectTier(396)).toBe(3)
  })
})

describe('SelectBar', () => {
  let host: HTMLDivElement
  let root: Root
  let width = 1400
  const observers = new Set<() => void>()
  const calls: string[] = []
  const props = {
    count: 2, busy: false, collections: [{ id: 'c1', name: 'Spring' }],
    onZip: () => { calls.push('zip') }, onSend: (t: string) => { calls.push(`send:${t}`) }, onHyperFrames: () => { calls.push('hf') },
    onCollection: (id: string) => { calls.push(`col:${id}`) }, onMore: (id: string) => { calls.push(`more:${id}`) }, onDelete: () => { calls.push('delete') }, onClear: () => { calls.push('clear') },
  }
  const mount = async (w: number): Promise<void> => {
    width = w
    await act(async () => { root.render(h(SelectBar, props as never)); for (const cb of observers) cb() })
  }
  const bar = (): HTMLElement => document.querySelector<HTMLElement>('[data-gallery-selectbar]')!
  const actions = (): string[] => [...bar().querySelectorAll<HTMLElement>('[data-select-action]')].map((n) => n.dataset['selectAction']!)

  beforeEach(() => {
    calls.length = 0
    observers.clear()
    vi.stubGlobal('ResizeObserver', class { cb: () => void; constructor(cb: () => void) { this.cb = cb } observe(): void { observers.add(this.cb) } disconnect(): void { observers.delete(this.cb) } })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width, height: 48, top: 0, left: 0, right: width, bottom: 48, x: 0, y: 0, toJSON: () => ({}) }))
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  })
  afterEach(() => { act(() => { root.unmount() }); host.remove(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('shows every action inline when there is room', async () => {
    await mount(1400)
    expect(actions()).toEqual(['zip', 'edit', 'video', 'enhance', 'hyperframes', 'collection', 'more', 'delete', 'clear'])
  })

  it('keeps Download and the three sends inline and moves the rest into ⋯ at ~1000px (the 1280 window)', async () => {
    await mount(976)
    expect(actions()).toEqual(['zip', 'edit', 'video', 'enhance', 'more', 'delete', 'clear'])
    expect(bar().dataset['tier']).toBe('1')
    await act(async () => { bar().querySelector<HTMLElement>('[data-select-action=more]')!.click() })
    const rows = [...document.querySelectorAll('[role=menuitem]')].map((n) => n.textContent)
    expect(rows).toEqual(['Make a video edit', 'Spring', 'New collection…', 'Add tag…', 'Favourite all'])
    await act(async () => { (document.querySelectorAll('[role=menuitem]')[1] as HTMLElement).click() })
    expect(calls).toEqual(['col:c1'])
  })

  it('goes icon-only (names stay on the buttons) and then keeps only Download, ⋯, Delete and Clear on a phone', async () => {
    await mount(600)
    expect(bar().dataset['tier']).toBe('2')
    expect(bar().querySelector<HTMLElement>('[data-select-action=edit]')!.getAttribute('aria-label')).toBe('Send to Edit')
    await mount(396)
    expect(actions()).toEqual(['zip', 'more', 'delete', 'clear'])
    await act(async () => { bar().querySelector<HTMLElement>('[data-select-action=more]')!.click() })
    const rows = [...document.querySelectorAll('[role=menuitem]')].map((n) => n.textContent)
    expect(rows.slice(0, 4)).toEqual(['Send to Edit', 'Send to Video', 'Send to Enhance', 'Make a video edit'])
    await act(async () => { (document.querySelectorAll('[role=menuitem]')[1] as HTMLElement).click() })
    expect(calls).toEqual(['send:video'])
  })
})

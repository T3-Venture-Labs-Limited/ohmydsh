// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { installMemoryStorage } from './helpers.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BRIDGE_ID, PANEL_ID, PANEL_ORDER, openStudioPanel, openStudioSettings, registerPlacement, type PlacementCtx } from '../../../src/client/page/placement.js'
import { studioBus } from '../../../src/client/studio-bus.js'
import { getState, resetStudioStore } from '../../../src/client/page/studio-store.js'

// The loader's `import('./client.workbench.js')` only exists after the build.
vi.mock('../../../src/client/page/page-loader.js', () => ({ StudioPageLazy: () => null }))

interface Registered { options: Record<string, unknown>; component: unknown }

function mockCtx(services: Record<string, unknown> = {}): { ctx: PlacementCtx; registered: Registered[]; injected: string[] } {
  const registered: Registered[] = []
  const injected: string[] = []
  const slots = {
    register(options: object, component: unknown) { registered.push({ options: options as Record<string, unknown>, component }); return () => {} },
    inject(key: string, factory: () => () => void) { injected.push(key); factory() },
  }
  const ctx: PlacementCtx = { slots, get: ((name: string) => services[name]) as never, effect: (fn) => { fn() } }
  return { ctx, registered, injected }
}
const find = (registered: Registered[], name: string): Registered[] => registered.filter((r) => r.options['name'] === name)

beforeEach(() => { installMemoryStorage(); resetStudioStore(); studioBus.setOpener(undefined); location.hash = '' })

describe('placement registration', () => {
  it('registers the left-menu entry, the keyed main panel and the scope bridge; no conversation tab, no right-sidebar tab', () => {
    const { ctx, registered, injected } = mockCtx()
    registerPlacement(ctx)
    const list = find(registered, 'sidebar.panellist')
    expect(list).toHaveLength(1)
    expect(list[0]!.options).toMatchObject({ id: PANEL_ID, order: PANEL_ORDER })
    expect((list[0]!.options['label'] as () => string)()).toBe('Studio')
    expect(find(registered, 'main')[0]!.options).toMatchObject({ key: 'dsh-studio' })
    expect(find(registered, 'conversation.input.right')[0]!.options).toMatchObject({ id: BRIDGE_ID })
    expect(find(registered, 'conversation.view')).toHaveLength(0)
    expect(find(registered, 'sidebar.right.pane.tab')).toHaveLength(0)
    expect(injected).toEqual(['sidebar.panellist', 'main', 'conversation.input.right'])
  })

  it('"Open in Studio" intents land in the store and open the panel through layout.selectPanel', () => {
    const selectPanel = vi.fn()
    const { ctx } = mockCtx({ layout: { selectPanel } })
    registerPlacement(ctx)
    studioBus.emit({ tab: 'create', prefill: { kind: 'image', op: 'upscale', source: 'a1', prompt: 'p' } })
    expect(selectPanel).toHaveBeenCalledWith('dsh-studio')
    expect(getState().mode).toBe('enhance')
    expect(getState().drafts.enhance).toMatchObject({ prompt: 'p', op: 'upscale', inputs: [{ role: 'source', assetId: 'a1' }] })
    studioBus.emit({ tab: 'gallery', assetId: 'z' })
    expect(getState()).toMatchObject({ mode: 'gallery', detail: { assetId: 'z' } })
    studioBus.emit({ tab: 'create', prefill: { kind: 'video', op: 'animate', firstFrame: 'f1', modelId: 'm' } })
    expect(getState().mode).toBe('video')
    expect(getState().drafts.video.inputs).toEqual([{ role: 'startFrame', assetId: 'f1' }])
    expect(selectPanel).toHaveBeenCalledTimes(3)
  })

  it('survives a host without the layout service', () => {
    const { ctx } = mockCtx()
    expect(openStudioPanel(ctx)).toBe(false)
    registerPlacement(ctx)
    expect(() => { studioBus.emit({ tab: 'styles' }) }).not.toThrow()
    expect(getState().mode).toBe('image')
  })

  it('settings gear opens Studio on the Plugins page when the navigation service exists', () => {
    const openBundle = vi.fn()
    expect(openStudioSettings(mockCtx().ctx)).toBeUndefined()
    openStudioSettings(mockCtx({ pluginNavigation: { openBundle } }).ctx)!()
    expect(openBundle).toHaveBeenCalledWith('@t3labs/ohmydsh-studio')
  })

  it('a layout that rejects the panel does not throw', () => {
    const { ctx } = mockCtx({ layout: { selectPanel: () => { throw new Error('no such panel') } } })
    expect(openStudioPanel(ctx)).toBe(false)
  })

  it('seeds the scope from DSH\'s persisted selection at registration (bridge fallback)', () => {
    localStorage.setItem('dsh.sessions.current', JSON.stringify({ sessionId: 'persisted-1' }))
    registerPlacement(mockCtx().ctx)
    expect(getState().scope).toMatchObject({ source: 'bridge', sessionId: 'persisted-1' })
  })
})

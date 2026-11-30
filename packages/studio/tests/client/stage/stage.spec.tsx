// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { underStyle, UNDER_MAX_WIDTH } from '../../../src/client/stage/ResultStage.js'
import { createElement as h, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installMemoryStorage } from '../page/helpers.js'
import { StageView } from '../../../src/client/stage/StageView.js'
import { RecentRail } from '../../../src/client/stage/RecentRail.js'
import { seedRequest } from '../../../src/client/stage/data.js'
import { clearToasts } from '../../../src/client/stage/toast.js'
import { getState, resetStudioStore, setStage, updateDraft, setScope } from '../../../src/client/page/studio-store.js'
import { assetCache } from '../../../src/client/workbench/gallery-data.js'
import { configureLive, liveStore, retainLive } from '../../../src/client/workbench/live.js'
import type { AssetRecord, JobView, OperationRequest } from '../../../src/client/workbench/types.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const asset = (id: string, over: Partial<AssetRecord> = {}): AssetRecord => ({
  id, sha256: id, kind: 'image', ext: 'png', mime: 'image/png', bytes: 100, width: 1536, height: 1024, createdAt: Date.now() - 5_000, source: 'generated', op: 'generate',
  modelId: 'grok-sub:grok-imagine', prompt: `prompt ${id}`, favorite: false, tags: [], jobId: 'job-1', ...over,
})
const job = (over: Partial<JobView> = {}): JobView => ({ id: 'job-1', state: 'running', op: 'generate', modelId: 'grok-sub:grok-imagine', provider: 'grok-sub' as never, createdAt: Date.now() - 12_000, startedAt: Date.now() - 12_000, updatedAt: Date.now(), assetIds: [], origin: 'ui', attempt: 1, prompt: 'a misty lake', ...over })
const request = (over: Partial<OperationRequest> = {}): OperationRequest => ({ op: 'generate', modelId: 'grok-sub:grok-imagine', prompt: 'a misty lake', inputs: {}, params: { n: 4, aspect_ratio: '3:2' }, ...over })

type Call = { method: string; path: string; search: string; body?: unknown }
let calls: Call[]
let handlers: ((c: Call) => unknown)[]
const reply = (body: unknown, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), json: async () => body, blob: async () => new Blob(['zip']) })

describe('stage views', () => {
  let host: HTMLDivElement
  let root: Root
  const q = (sel: string): HTMLElement | null => host.querySelector<HTMLElement>(sel)
  const qa = (sel: string): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(sel)]
  const flush = async (): Promise<void> => { await act(async () => { await new Promise((r) => setTimeout(r, 0)) }) }
  const click = async (el: Element | null | undefined): Promise<void> => { await act(async () => { (el as HTMLElement).click(); await new Promise((r) => setTimeout(r, 0)) }) }
  const mount = async (mode: 'image' | 'video' = 'image'): Promise<void> => { await act(async () => { root.render(h(StageView, { mode, scope: getState().scope })) }); await flush() }
  const seedAssets = (...list: AssetRecord[]): void => { assetCache.set(Object.fromEntries(list.map((a) => [a.id, a]))) }
  const setJob = (j: JobView): void => { liveStore.set((s) => ({ ...s, jobs: { ...s.jobs, [j.id]: j } })) }

  beforeEach(() => {
    installMemoryStorage(); resetStudioStore(); clearToasts()
    liveStore.set({ jobs: {}, connected: false, loaded: true }); assetCache.set({})
    calls = []; handlers = []
    vi.stubGlobal('fetch', vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost')
      const call: Call = { method: init?.method ?? 'GET', path: url.pathname.replace('/plugins/dsh-studio/v2', ''), search: url.search, ...(init?.body === undefined ? {} : { body: JSON.parse(String(init.body)) }) }
      calls.push(call)
      for (const handler of handlers) { const out = handler(call); if (out !== undefined) return out }
      if (call.path === '/assets') return reply({ items: [], total: 0 })
      return reply({ error: 'not-found' }, 404)
    }))
    host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  })
  afterEach(() => { act(() => { root.unmount() }); host.remove(); document.body.innerHTML = ''; vi.unstubAllGlobals() })

  describe('result stage: states', () => {
    it('empty stage shows the empty state with the hero prompt and no docked prompt', async () => {
      await mount()
      expect(q('[data-empty="image"]')).not.toBeNull()
      expect(q('[data-variant="hero"]')).not.toBeNull()
      expect(q('[data-variant="docked"]')).toBeNull()
    })

    it('queued job: placeholder tiles for the requested count, Cancel, and a status line; running shows the percentage and ETA', async () => {
      seedRequest('job-1', request()); setJob(job({ state: 'queued' })); setStage('image', { jobIds: ['job-1'], assetIds: [] })
      await mount()
      expect(qa('[data-pending="true"]')).toHaveLength(4)
      expect(q('.svs-progress')?.textContent).toContain('Waiting for a slot')
      expect(q('[data-variant="docked"]')).not.toBeNull()
      await act(async () => { setJob(job({ state: 'running', progress: 0.5, startedAt: Date.now() - 20_000 })) })
      expect(q('.svs-progress')?.textContent).toContain('Generating · 50%')
      expect(q('.svs-progress')?.textContent).toMatch(/about \d+ s left/)
      expect(q('.svs-progress [role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('50')
    })

    it('Cancel posts to /jobs/:id/cancel and shows the canceled job', async () => {
      seedRequest('job-1', request()); setJob(job()); setStage('image', { jobIds: ['job-1'], assetIds: [] })
      handlers.push((c) => (c.path === '/jobs/job-1/cancel' ? reply({ job: job({ state: 'canceled', updatedAt: Date.now() + 1 }) }) : undefined))
      await mount()
      await click([...host.querySelectorAll('button')].find((b) => b.textContent === 'Cancel'))
      expect(calls.some((c) => c.method === 'POST' && c.path === '/jobs/job-1/cancel')).toBe(true)
      expect(q('.svs-error')?.getAttribute('data-phase')).toBe('canceled')
    })

    it('partial results show as they arrive: finished tiles first, placeholders for the rest', async () => {
      seedRequest('job-1', request()); seedAssets(asset('a1'), asset('a2'))
      setJob(job({ assetIds: ['a1', 'a2'] })); setStage('image', { jobIds: ['job-1'], assetIds: [] })
      await mount()
      expect(qa('.svs-tile[data-asset-id]')).toHaveLength(2)
      expect(qa('[data-pending="true"]')).toHaveLength(2)
      // the grid is a list: every cell (result, pending) is a list item, nothing else sits directly in it
      expect(qa('.svs-grid > *').every((cell) => cell.getAttribute('role') === 'listitem')).toBe(true)
    })

    it('succeeded: tiles, meta line (prompt, model, aspect · size, count, scope) and the action row; the store keeps the asset ids', async () => {
      seedRequest('job-1', request()); seedAssets(...['a1', 'a2', 'a3', 'a4'].map((id) => asset(id)))
      setScope({ source: 'bridge', sessionId: 's1', sessionTitle: 'Spring campaign', workspaceTitle: 'myah' }); setJob(job({ state: 'succeeded', assetIds: ['a1', 'a2', 'a3', 'a4'] }))
      setStage('image', { jobIds: ['job-1'], assetIds: [] })
      await mount()
      expect(qa('.svs-tile[data-asset-id]')).toHaveLength(4)
      const meta = q('.svs-meta')?.textContent ?? ''
      expect(meta).toContain('prompt a1'); expect(meta).toContain('3:2 · 1536 × 1024'); expect(meta).toContain('4 images'); expect(meta).toContain('Just now')
      expect(getState().stage.image.assetIds).toEqual(['a1', 'a2', 'a3', 'a4'])
      expect(q('[data-actions]')).not.toBeNull()
    })

    it('failed: error card with the error text and Retry; Retry posts and puts the new job on the stage', async () => {
      seedRequest('job-1', request()); setJob(job({ state: 'failed', error: { kind: 'provider', message: 'Quota exceeded' } })); setStage('image', { jobIds: ['job-1'], assetIds: [] })
      handlers.push((c) => (c.path === '/jobs/job-1/retry' ? reply({ job: job({ id: 'job-2', state: 'queued', attempt: 2 }) }) : undefined))
      await mount()
      expect(q('.svs-error')?.textContent).toContain('Quota exceeded')
      await click([...host.querySelectorAll('button')].find((b) => b.textContent === 'Retry'))
      expect(calls.some((c) => c.path === '/jobs/job-1/retry')).toBe(true)
      expect(getState().stage.image.jobIds).toEqual(['job-2'])
      expect(qa('[data-pending="true"]').length).toBeGreaterThan(0)
    })

    it('a job id the host does not know is dropped from the stage (back to the empty state)', async () => {
      setStage('image', { jobIds: ['job-gone'], assetIds: [] })
      await mount(); await flush()
      expect(getState().stage.image.jobIds).toEqual([])
      expect(q('[data-empty="image"]')).not.toBeNull()
    })
  })

  describe('grid layout by count', () => {
    it.each([[1, 1], [2, 2], [3, 2], [4, 2]])('%i image(s) → %i column(s); all tiles share one size', async (count, cols) => {
      const list = Array.from({ length: count }, (_, i) => asset(`g${String(count)}${String(i)}`, { jobId: undefined }))
      seedAssets(...list); setStage('image', { jobIds: [], assetIds: list.map((a) => a.id) })
      await mount()
      const grid = q('.svs-grid')!
      expect(grid.getAttribute('data-count')).toBe(String(count)); expect(grid.getAttribute('data-cols')).toBe(String(cols))
      const tiles = qa('.svs-tile[data-asset-id]')
      expect(tiles).toHaveLength(count)
      expect(new Set(tiles.map((t) => t.style.width)).size).toBe(1)
      expect(grid.style.gridTemplateColumns).toContain(`repeat(${String(cols)},`)
    })
  })

  describe('actions', () => {
    const stageImages = async (): Promise<void> => {
      seedAssets(asset('a1'), asset('a2')); setStage('image', { jobIds: [], assetIds: ['a1', 'a2'] }); await mount()
    }
    const send = async (kind: string): Promise<void> => { await click(q(`[data-send="${kind}"]`)) }

    it('Send to Video / Edit / Enhance use the right input roles and switch mode', async () => {
      await stageImages()
      await send('video'); expect(getState().mode).toBe('video'); expect(getState().drafts.video.inputs).toEqual([{ role: 'startFrame', assetId: 'a1' }]); expect(getState().drafts.video.op).toBe('animate')
    })

    it.each([['edit', 'edit', 'source'], ['enhance', 'enhance', 'source']])('Send to %s → mode %s, role %s', async (kind, mode, role) => {
      await stageImages(); await send(kind)
      expect(getState().mode).toBe(mode); expect(getState().drafts[mode as 'edit' | 'enhance'].inputs).toEqual([{ role, assetId: 'a1' }])
    })

    it('Send to acts on the tile the pointer touched last', async () => {
      await stageImages()
      await act(async () => { qa('.svs-tile[data-asset-id="a2"]')[0]!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })
      await act(async () => { qa('.svs-tile[data-asset-id="a2"]')[0]!.dispatchEvent(new FocusEvent('focusin', { bubbles: true })) })
      await send('edit')
      expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'a2' }])
    })

    it('video results: Restyle sends the clip as the video input, Extend opens video mode with op extend, Enhance sends it to enhance', async () => {
      const clip = asset('v1', { kind: 'video', ext: 'mp4', mime: 'video/mp4', op: 'animate', durationMs: 6000, hasAudio: true, width: 1280, height: 720 })
      seedAssets(clip); setStage('video', { jobIds: [], assetIds: ['v1'] }); await mount('video')
      expect(q('video')?.getAttribute('poster')).toContain('/assets/v1/poster')
      expect(qa('[data-actions] [data-send]').map((b) => b.getAttribute('data-send'))).toEqual(['restyle', 'extend', 'enhance'])
      await send('restyle'); expect(getState().mode).toBe('restyle'); expect(getState().drafts.restyle.inputs).toEqual([{ role: 'video', assetId: 'v1' }])
      await mount('video'); await send('extend')
      expect(getState().mode).toBe('video'); expect(getState().drafts.video.op).toBe('extend'); expect(getState().drafts.video.inputs).toEqual([{ role: 'video', assetId: 'v1' }])
      await mount('video'); await send('enhance'); expect(getState().mode).toBe('enhance'); expect(getState().drafts.enhance.inputs).toEqual([{ role: 'video', assetId: 'v1' }])
    })

    it('Reuse settings loads the batch settings into the matching mode', async () => {
      seedAssets(asset('a1', { params: { aspect_ratio: '3:2' } }), asset('a2')); setStage('image', { jobIds: [], assetIds: ['a1', 'a2'] }); await mount()
      handlers.push((c) => (c.path === '/assets/a1' ? reply({ asset: asset('a1', { params: { aspect_ratio: '3:2' } }), parents: [], children: [] }) : undefined))
      await click(q('[data-action="reuse"]'))
      expect(getState().mode).toBe('image'); expect(getState().drafts.image.prompt).toBe('prompt a1'); expect(getState().drafts.image.params['aspect_ratio']).toBe('3:2')
    })

    it('Variations resubmits the stored request without its seed, in the current session, and shows the new job', async () => {
      seedRequest('job-1', request({ params: { n: 4, seed: 7 } })); seedAssets(asset('a1')); setJob(job({ state: 'succeeded', assetIds: ['a1'] }))
      setScope({ source: 'bridge', sessionId: 's9' }); setStage('image', { jobIds: ['job-1'], assetIds: [] })
      handlers.push((c) => (c.method === 'POST' && c.path === '/jobs' ? reply({ job: job({ id: 'job-9', state: 'queued' }) }) : undefined))
      await mount()
      await click(q('[data-action="variations"]'))
      const post = calls.find((c) => c.method === 'POST' && c.path === '/jobs')!
      expect(post.body).toMatchObject({ op: 'generate', prompt: 'a misty lake', params: { n: 4 }, sessionId: 's9' })
      expect((post.body as { params: Record<string, unknown> }).params['seed']).toBeUndefined()
      expect(getState().stage.image.jobIds).toEqual(['job-9'])
    })

    it('Copy prompt writes the prompt to the clipboard', async () => {
      const writeText = vi.fn(async () => undefined)
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
      await stageImages(); await click(q('[data-action="copy-prompt"]'))
      expect(writeText).toHaveBeenCalledWith('prompt a1')
    })

    it('Download all with several results asks the host for a ZIP', async () => {
      handlers.push((c) => (c.method === 'POST' && c.path === '/assets/zip' ? reply({}) : undefined))
      URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn()
      await stageImages(); await click(q('[data-action="download"]'))
      expect(calls.find((c) => c.path === '/assets/zip')?.body).toEqual({ ids: ['a1', 'a2'] })
    })

    it('Delete asks first: Cancel does nothing, Delete removes every result of the batch and returns to the empty state', async () => {
      await stageImages()
      handlers.push((c) => (c.method === 'DELETE' ? reply({ ok: true }) : undefined))
      await click(q('[data-action="delete"]'))
      const dialog = document.querySelector('[role="dialog"]')!
      expect(dialog.textContent).toContain('Delete 2 results?')
      await click([...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Cancel'))
      expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
      await click(q('[data-action="delete"]'))
      await click([...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent === 'Delete'))
      expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.path).sort()).toEqual(['/assets/a1', '/assets/a2'])
      expect(getState().stage.image.assetIds).toEqual([])
      expect(q('[data-empty="image"]')).not.toBeNull()
    })

    it('the favourite heart flips at once (optimistic) and PATCHes the host', async () => {
      await stageImages()
      handlers.push((c) => (c.method === 'PATCH' ? reply({ asset: asset('a1', { favorite: true }) }) : undefined))
      await click(qa('.svs-q-fav')[0])
      expect(assetCache.get()['a1']?.favorite).toBe(true)
      expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ favorite: true })
    })

    it('clicking an image opens the lightbox on it; Escape closes it', async () => {
      handlers.push((c) => (c.path === '/assets/a2' ? reply({ asset: asset('a2'), parents: [], children: [] }) : c.path === '/assets/a2/lineage' ? reply({ nodes: [], edges: [] }) : undefined))
      await stageImages(); await click(qa('.svs-tile[data-asset-id="a2"] .svs-tile-open')[0])
      const dialog = document.querySelector('[role="dialog"]')!
      expect(dialog.getAttribute('aria-label')).toBe('prompt a2')
      expect(dialog.querySelectorAll('[data-send]').length).toBeGreaterThan(0)
      await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((r) => setTimeout(r, 0)) })
      expect(document.querySelector('.svs-lb')).toBeNull()
    })
  })

  describe('empty state', () => {
    it('names the scope, shows four example cards, and a click fills the prompt (not generates)', async () => {
      setScope({ source: 'bridge', sessionId: 's1', sessionTitle: 'Spring campaign visuals', workspaceTitle: 'myah' })
      await mount()
      expect(q('.svs-empty p')?.textContent).toContain('Results are filed under Spring campaign visuals in myah.')
      const cards = qa('.svs-fc')
      expect(cards).toHaveLength(4)
      await click(cards[1])
      expect(getState().drafts.image.prompt).toBe(cards[1]!.getAttribute('title'))
      expect(getState().drafts.image.prompt).toContain('fawn')
      expect(calls.some((c) => c.method === 'POST')).toBe(false)
    })

    it('uses the chosen model\'s own examples when the host has them (prompts only), else the built-in set; video has its own', async () => {
      updateDraft('image', { modelId: 'replicate:acme/model' })
      handlers.push((c) => (c.path === '/models/examples' ? reply({ available: true, examples: [{ title: 'Neon street', pageUrl: 'https://x', thumbUrl: 'https://replicate.delivery/x.png', input: { prompt: 'neon street at night, rain' } }] }) : undefined))
      await mount()
      const cards = qa('.svs-fc')
      expect(cards).toHaveLength(4)
      expect(cards[0]!.textContent).toBe('Neon street'); expect(cards[0]!.getAttribute('title')).toBe('neon street at night, rain')
      expect(host.querySelector('img[src^="http"]')).toBeNull()
      await act(async () => { root.unmount() }); root = createRoot(host)
      resetStudioStore(); await mount('video')
      expect(q('.svs-empty h1')?.textContent).toBe('Video'); expect(qa('.svs-fc')[0]!.textContent).toContain('Waterfall')
      expect(qa('.svs-fan > *').every((cell) => cell.getAttribute('role') === 'listitem')).toBe(true)
    })

    it('without a chat the subtitle says results are not filed under one', async () => {
      await mount()
      expect(q('.svs-empty p')?.textContent).toContain('Open a chat to file results under it')
      act(() => { setScope({ source: 'picked' }) }); await act(async () => { root.unmount() }); root = createRoot(host); await mount()
      expect(q('.svs-empty p')?.textContent).toContain('not filed under a chat')
    })
  })

  describe('video', () => {
    it('generating shows the ETA headline, a status line and Cancel in a player-sized card', async () => {
      setJob(job({ op: 'animate', modelId: 'google:veo', state: 'running', progress: 0.25, startedAt: Date.now() - 60_000 })); seedRequest('job-1', request({ op: 'animate', params: { aspect_ratio: '16:9' } })); setStage('video', { jobIds: ['job-1'], assetIds: [] })
      await mount('video')
      const card = q('[data-generating="true"]')!
      expect(card.querySelector('h2')?.textContent).toBe('About 3 min left')
      expect(card.textContent).toContain('Cancel')
      expect(card.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('25')
    })

    it('the player has custom controls: play/pause, time, scrub, mute, fullscreen, menu', async () => {
      const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => undefined)
      seedAssets(asset('v1', { kind: 'video', ext: 'mp4', op: 'animate', durationMs: 6000, width: 1280, height: 720, jobId: undefined })); setStage('video', { jobIds: [], assetIds: ['v1'] }); await mount('video')
      expect(q('.svs-pl-time')?.textContent).toBe('0:00 / 0:06')
      expect(q('video')?.hasAttribute('controls')).toBe(false)
      await click(q('.svs-pl-center'))
      expect(play).toHaveBeenCalled()
      expect(q('input.svs-scrub')?.getAttribute('aria-label')).toBe('Seek')
      expect(q('button[aria-label="Mute"]')).not.toBeNull(); expect(q('button[aria-label="Fullscreen"]')).not.toBeNull(); expect(q('button[aria-label="More actions"]')).not.toBeNull()
      play.mockRestore()
    })
  })

  describe('recent rail', () => {
    const rail = async (mode: 'image' | 'video' = 'image'): Promise<void> => { await act(async () => { root.render(h(RecentRail, { mode, scope: getState().scope })) }); await flush() }
    const items = [
      asset('r1'), asset('r2', { jobId: 'job-2' }), asset('r3', { op: 'edit', jobId: 'job-3' }), asset('r4', { source: 'import', op: undefined as never, jobId: undefined }),
      asset('r5', { op: 'upscale', jobId: 'job-5' }), asset('r6', { jobId: 'job-2' }),
    ]

    it('asks for this scope and kind (session, kind=image), keeps only results of this mode, newest first', async () => {
      setScope({ source: 'bridge', sessionId: 's1' })
      handlers.push((c) => (c.path === '/assets' ? reply({ items, total: items.length }) : undefined))
      await rail()
      const request = calls.find((c) => c.path === '/assets')!
      expect(request.search).toContain('session=s1'); expect(request.search).toContain('kind=image'); expect(request.search).toContain('sort=newest')
      expect(qa('[data-rail-item]').map((b) => b.getAttribute('data-asset-id'))).toEqual(['r1', 'r2', 'r6'])
    })

    it('scope filters: "No session" → noSession=1, workspace-only → workspace=, no scope → none; video mode asks for kind=video', async () => {
      setScope({ source: 'picked' }); await rail(); expect(calls.find((c) => c.path === '/assets')?.search).toContain('noSession=1')
      calls.length = 0; act(() => { setScope({ source: 'none', workspaceRoot: '/w/myah' }) }); await rail(); expect(calls.find((c) => c.path === '/assets')?.search).toContain('workspace=%2Fw%2Fmyah')
      calls.length = 0; act(() => { setScope({ source: 'none' }) }); await rail('video'); const s = calls.find((c) => c.path === '/assets')!.search
      expect(s).toContain('kind=video'); expect(s).not.toContain('session=')
    })

    it('click puts the clicked result\'s batch on the stage (siblings of the same job), single results alone; the selected thumb has the ring', async () => {
      handlers.push((c) => (c.path === '/assets' ? reply({ items, total: items.length }) : undefined))
      await rail()
      await click(q('[data-asset-id="r6"]'))
      expect(getState().stage.image).toEqual({ jobIds: [], assetIds: ['r6', 'r2'] })
      expect(q('[data-asset-id="r6"]')?.className).toContain('is-selected')
      // buttons keep their own role; the list items are wrappers
      expect(q('[data-asset-id="r6"]')?.getAttribute('role')).toBeNull()
      expect(q('[data-asset-id="r6"]')?.parentElement?.getAttribute('role')).toBe('listitem')
      await click(q('[data-asset-id="r1"]'))
      expect(getState().stage.image.assetIds).toEqual(['r1'])
    })

    it('arrow keys walk the thumbnails', async () => {
      handlers.push((c) => (c.path === '/assets' ? reply({ items, total: items.length }) : undefined))
      await rail()
      const buttons = qa('[data-rail-item]'); buttons[0]!.focus()
      await act(async () => { buttons[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })) })
      expect(document.activeElement).toBe(buttons[1])
      await act(async () => { buttons[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })) })
      expect(document.activeElement).toBe(buttons[2])
    })

    it('a live asset frame for this scope and mode is inserted at the top; one for another session or mode is not', async () => {
      setScope({ source: 'bridge', sessionId: 's1' })
      handlers.push((c) => (c.path === '/assets' ? reply({ items: [asset('r1', { sessionId: 's1' })], total: 1 }) : undefined))
      const pushes: ((frame: unknown) => void)[] = []
      configureLive((signal) => ({ [Symbol.asyncIterator]: async function* () {
        const queue: unknown[] = []; let wake: (() => void) | undefined
        pushes.push((f) => { queue.push(f); wake?.() }); signal.addEventListener('abort', () => wake?.())
        while (!signal.aborted) { if (queue.length > 0) { yield queue.shift(); continue } await new Promise<void>((r) => { wake = r }) }
      } }), { host: {}, doc: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} } as never })
      const release = retainLive()
      await rail()
      const emit = async (a: AssetRecord): Promise<void> => { await act(async () => { pushes.at(-1)!({ event: 'asset', data: a }); await new Promise((r) => setTimeout(r, 5)) }) }
      await emit(asset('new1', { sessionId: 's1' }))
      expect(qa('[data-rail-item]').map((b) => b.getAttribute('data-asset-id'))).toEqual(['new1', 'r1'])
      await emit(asset('other', { sessionId: 's2' })); await emit(asset('edit1', { sessionId: 's1', op: 'edit' })); await emit(asset('vid1', { sessionId: 's1', kind: 'video', op: 'animate' }))
      expect(qa('[data-rail-item]').map((b) => b.getAttribute('data-asset-id'))).toEqual(['new1', 'r1'])
      release()
    })

    it('"All in Gallery" opens the Gallery filtered to this mode\'s kind', async () => {
      handlers.push((c) => (c.path === '/assets' ? reply({ items: [asset('r1')], total: 1 }) : undefined))
      await rail('image'); await click(q('[data-rail-gallery]'))
      expect(getState().mode).toBe('gallery'); expect(getState().gallery.kind).toBe('image')
    })

    it('is hidden while the scope has nothing for this mode, and deleted assets leave it', async () => {
      await rail(); expect(q('[data-rail]')).toBeNull()
      handlers.push((c) => (c.path === '/assets' ? reply({ items: [asset('r1'), asset('r2', { jobId: 'x' })], total: 2 }) : undefined))
      await act(async () => { root.unmount() }); root = createRoot(host)
      await rail(); expect(qa('[data-rail-item]')).toHaveLength(2)
      await act(async () => { assetCache.set((s) => ({ ...s, r1: { ...s['r1']!, deletedAt: 1 } })) })
      expect(qa('[data-rail-item]').map((b) => b.getAttribute('data-asset-id'))).toEqual(['r2'])
    })
  })
})

describe('under-result block width', () => {
  it('is left alone when the picture is already wide enough', () => {
    expect(underStyle(800, 1000)).toBeUndefined()
  })
  it('extends to the right of a narrower picture, left-aligned with it, never past the stage', () => {
    const style = underStyle(457, 760)!
    expect(style.width).toBe(608) // (760 + 457) / 2
    expect(style.marginRight).toBe(457 - 608)
    const left = (760 - 457) / 2
    expect((style.width as number) + left).toBeLessThanOrEqual(760)
    expect(underStyle(300, 2000)!.width).toBe(UNDER_MAX_WIDTH)
  })
})

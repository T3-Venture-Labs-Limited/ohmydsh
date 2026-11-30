// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, fire, flush, h, key, mount, q, qa } from '../../kit/helpers.ts'
import { installMemoryStorage } from '../page/helpers.js'
import { ALL_CONFIGURED, asset as baseAsset, IMAGE_MODELS } from '../prompt/fixtures.js'
import { EditView, EnhanceView, RestyleView, forgetExpansions } from '../../../src/client/modes/index.js'
import { getState, resetStudioStore, updateDraft } from '../../../src/client/page/studio-store.js'
import { assetCache } from '../../../src/client/workbench/gallery-data.js'
import { liveStore, modelsStore } from '../../../src/client/workbench/live.js'
import type { AssetEdge, AssetRecord } from '../../../src/client/workbench/types.js'

const painted = vi.hoisted(() => ({ cover: 0, seq: 0, children: {} as Record<string, number> }))
vi.mock('../../../src/client/workbench/mask-canvas.js', async (original) => ({
  ...(await original<typeof import('../../../src/client/workbench/mask-canvas.js')>()),
  applyOp: vi.fn(), replay: vi.fn(), fractionOf: () => painted.cover,
  exportMaskPng: vi.fn(async () => ({ blob: new Blob(['png'], { type: 'image/png' }), editedFraction: painted.cover })),
}))

interface Call { method: string; path: string; search: string; body?: unknown }
let calls: Call[]
let lineage: { nodes: AssetRecord[]; edges: AssetEdge[] }
const ok = (data: unknown, status = 200): Response => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
const rec = (id: string, over: Partial<AssetRecord> = {}): AssetRecord => ({ ...baseAsset(id), width: 1024, height: 768, ...over })
const edge = (childId: string, parentId: string, role: AssetEdge['role'] = 'source'): AssetEdge => ({ childId, parentId, role, ord: 0 })
const SRC = rec('src1', { title: 'pier' })

function stubFetch(): void {
  vi.stubGlobal('fetch', vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    const path = url.pathname.replace('/plugins/dsh-studio/v2', '')
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ method, path, search: url.search, ...(body === undefined ? {} : { body }) })
    if (path === '/estimate') return ok({ ok: true, configured: true, issues: [], estimateUsd: 0.13 })
    if (path === '/masks' && method === 'POST') return ok({ asset: rec(painted.seq === 0 ? 'mask1' : `mask${String(painted.seq)}`, { source: 'derived', tags: ['mask'] }), stats: { width: 1024, height: 768, editedFraction: painted.cover } }, 201)
    if (path === '/assets/expand') { const n = painted.seq === 0 ? '1' : String(painted.seq); return ok({ image: rec(`grown${n}`, { source: 'derived', tags: ['outpaint'], width: 1088, height: 768 }), mask: rec(`gmask${n}`, { source: 'derived', tags: ['mask'], width: 1088, height: 768 }), width: 1088, height: 768 }, 201) }
    if (path === '/assets/import') return ok({ asset: rec('up1', { source: 'import' }) })
    if (path === '/assets') return ok({ items: [rec('recent1', { source: 'import' }), rec('recent2', { source: 'import' })], total: 2 })
    const lin = /^\/assets\/([^/]+)\/lineage$/.exec(path)
    if (lin !== null) return ok(lineage)
    const one = /^\/assets\/([^/]+)$/.exec(path)
    if (one !== null && method === 'DELETE') return ok({ ok: true })
    if (one !== null) return ok({ asset: assetCache.get()[one[1]!] ?? rec(one[1]!), parents: [], children: Array.from({ length: painted.children[one[1]!] ?? 0 }, () => edge('x', one[1]!, 'mask')) })
    return ok({})
  }))
}

const canvasStub = { clearRect() {}, drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData() {} }
const scope = () => ({ mode: 'edit' as const, scope: getState().scope })
const send = (): HTMLButtonElement => q<HTMLButtonElement>('button.svp-send')
const pointer = (el: Element, type: string, x = 10, y = 10): void => { fire(el, new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })) }
const paint = (): void => { const c = q('canvas.svm-mask'); pointer(c, 'pointerdown', 10, 10); pointer(c, 'pointermove', 40, 40); pointer(c, 'pointerup', 40, 40) }

function useInpaintSource(over: Record<string, string | number> = {}): void {
  assetCache.set({ src1: SRC })
  updateDraft('edit', { inputs: [{ role: 'source', assetId: 'src1' }], op: 'inpaint', params: { edit_mode: 'inpaint', ...over }, modelId: 'openai:gpt-image', prompt: 'a pink sky' })
}

beforeEach(() => {
  installMemoryStorage(); resetStudioStore(); forgetExpansions(); calls = []; painted.cover = 0; painted.seq = 0; painted.children = {}
  lineage = { nodes: [SRC], edges: [] }
  assetCache.set({}); liveStore.set({ jobs: {}, connected: false, loaded: true })
  modelsStore.set({ status: 'ready', models: IMAGE_MODELS, configured: ALL_CONFIGURED })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(canvasStub as unknown as CanvasRenderingContext2D)
  stubFetch()
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })

describe('drop zone', () => {
  it('empty Edit shows the drop zone, Upload / Gallery and recent picks; the prompt box is docked', async () => {
    mount(h(EditView, scope()))
    await flush()
    const zone = q('[data-svm-empty="edit"]')
    expect(zone.textContent).toContain('Drop an image, paste with Ctrl+V, or pick one from the Gallery')
    expect(qa('button', zone).map((b) => b.textContent)).toEqual(expect.arrayContaining(['Upload', 'Gallery']))
    expect(qa('.svm-pick')).toHaveLength(2)
    expect(q('[data-prompt-box]').getAttribute('data-mode')).toBe('edit')
  })

  it('a chosen file is uploaded and becomes the `source` input', async () => {
    mount(h(EditView, scope()))
    await flush()
    const input = q<HTMLInputElement>('input[type="file"]')
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'pier.png', { type: 'image/png' })], configurable: true })
    fire(input, new Event('change', { bubbles: true }))
    await flush(5)
    expect(calls.some((c) => c.path === '/assets/import' && c.method === 'POST')).toBe(true)
    expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'up1' }])
    expect(document.querySelector('[data-svm-empty]')).toBeNull()
    expect(q('[data-svm-stage="edit"]')).toBeTruthy()
  })

  it('dropping a file and pasting an image (outside the prompt) both set the source', async () => {
    mount(h(EditView, scope()))
    await flush()
    const png = new File(['x'], 'p.png', { type: 'image/png' })
    const drop = new Event('drop', { bubbles: true, cancelable: true }) as Event & { dataTransfer?: unknown }
    drop.dataTransfer = { files: [png], types: ['Files'], getData: () => '' }
    fire(q('.svm-drop'), drop)
    await flush(5)
    expect(getState().drafts.edit.inputs[0]).toEqual({ role: 'source', assetId: 'up1' })

    cleanup(); resetStudioStore(); calls = []
    mount(h(EditView, scope())); await flush()
    const outside = new Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData?: unknown }
    outside.clipboardData = { files: [png] }
    fire(document.body, outside)
    await flush(5)
    expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'up1' }])
  })

  it('clicking a recent pick sets it as the source; a video is refused by Edit but accepted as the Restyle `video` role', async () => {
    mount(h(EditView, scope())); await flush()
    click(qa('.svm-pick')[0]!)
    await flush()
    expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'recent1' }])
    cleanup(); resetStudioStore()
    mount(h(RestyleView, { mode: 'restyle', scope: getState().scope })); await flush()
    expect(q('[data-svm-empty="restyle"]').textContent).toContain('a video')
    const input = q<HTMLInputElement>('input[type="file"]')
    expect(input.accept).toBe('video/*')
  })
})

describe('edit: palette, shortcuts, mask', () => {
  it('shows the palette in Inpaint with tooltips naming the shortcuts, and hides it in plain Edit', async () => {
    useInpaintSource()
    mount(h(EditView, scope())); await flush()
    const labels = qa('[data-palette] button').map((b) => b.getAttribute('aria-label'))
    expect(labels).toEqual(['Brush (B)', 'Eraser (E)', 'Expand canvas (X)', 'Undo (Ctrl+Z)', 'Redo (Ctrl+Shift+Z)', 'Clear mask'])
    expect(q('[data-tool="brush"]').getAttribute('aria-pressed')).toBe('true')
    expect(document.body.textContent).not.toContain('Select subject')
    act(() => { updateDraft('edit', { op: 'edit', params: { edit_mode: 'edit' } }) })
    await flush()
    expect(document.querySelector('[data-palette]')).toBeNull()
  })

  it('B / E / X pick tools (X switches the prompt to Expand), [ ] resize the brush, Ctrl+Z undoes — and none of it fires while typing in the prompt', async () => {
    useInpaintSource({ brush_size: 24 })
    painted.cover = 0.2
    mount(h(EditView, scope())); await flush()
    key(document.body, 'e')
    expect(q('[data-tool="eraser"]').getAttribute('aria-pressed')).toBe('true')
    key(document.body, 'b')
    expect(q('[data-tool="brush"]').getAttribute('aria-pressed')).toBe('true')
    key(document.body, '[')
    expect(getState().drafts.edit.params['brush_size']).toBe(20)
    key(document.body, ']'); key(document.body, ']')
    expect(getState().drafts.edit.params['brush_size']).toBe(26) // +15 % per press: 20 → 23 → 26

    // typing in the prompt never triggers a tool
    const prompt = q('textarea')
    key(prompt, 'e'); key(prompt, 'x'); key(prompt, '[')
    expect(q('[data-tool="brush"]').getAttribute('aria-pressed')).toBe('true')
    expect(getState().drafts.edit.params['edit_mode']).toBe('inpaint')
    expect(getState().drafts.edit.params['brush_size']).toBe(26)

    paint()
    expect(q<HTMLButtonElement>('[data-action="undo"]').disabled).toBe(false)
    key(prompt, 'z', { ctrlKey: true })
    expect(q<HTMLButtonElement>('[data-action="undo"]').disabled).toBe(false) // typing: the shortcut stayed out of it
    key(document.body, 'z', { ctrlKey: true })
    expect(q<HTMLButtonElement>('[data-action="undo"]').disabled).toBe(true)
    expect(q<HTMLButtonElement>('[data-action="redo"]').disabled).toBe(false)
    key(document.body, 'z', { ctrlKey: true, shiftKey: true })
    expect(q<HTMLButtonElement>('[data-action="redo"]').disabled).toBe(true)

    key(document.body, 'x')
    expect(getState().drafts.edit.params['edit_mode']).toBe('expand')
    expect(getState().drafts.edit.op).toBe('inpaint')
    await flush()
    expect(document.querySelector('[data-expand]')).not.toBeNull()
  })

  it('painting exports the mask, sets the `mask` input and unlocks Generate; clearing takes it away again', async () => {
    useInpaintSource()
    mount(h(EditView, scope())); await flush(20)
    expect(send().disabled).toBe(true)
    expect(document.body.textContent).toContain('Paint a mask on the source image first.')
    expect(q('[data-chip="mask"]').textContent).toBe('Paint over the area to change')

    painted.cover = 0.41
    paint()
    // while the new mask is being saved, Generate stays locked
    expect(getState().drafts.edit.inputs.some((i) => i.role === 'mask')).toBe(false)
    expect(q('[data-chip="mask"]').textContent).toBe('Mask covers 41%')
    await flush(700)
    const post = calls.find((c) => c.path === '/masks' && c.method === 'POST')
    expect(post?.search).toBe('?source=src1')
    expect(getState().drafts.edit.inputs).toContainEqual({ role: 'mask', assetId: 'mask1' })
    await flush(60)
    expect(document.body.textContent).not.toContain('Paint a mask on the source image first.')
    expect(send().disabled).toBe(false)

    click(q('[data-action="clear"]'))
    await flush(20)
    expect(getState().drafts.edit.inputs.some((i) => i.role === 'mask')).toBe(false)
    expect(send().disabled).toBe(true)
  })

  it('a superseded unsaved mask is discarded; one something was made from is kept; clearing discards the pending one', async () => {
    useInpaintSource()
    mount(h(EditView, scope())); await flush(20)
    const deletes = (): string[] => calls.filter((c) => c.method === 'DELETE').map((c) => c.path)
    painted.cover = 0.3; painted.seq = 1; paint(); await flush(700)
    expect(getState().drafts.edit.inputs).toContainEqual({ role: 'mask', assetId: 'mask1' })
    expect(deletes()).toEqual([])
    painted.seq = 2; paint(); await flush(700)
    expect(getState().drafts.edit.inputs).toContainEqual({ role: 'mask', assetId: 'mask2' })
    expect(deletes()).toEqual(['/assets/mask1'])
    painted.children['mask2'] = 1 // a result was made from it: never discarded
    painted.seq = 3; paint(); await flush(700)
    expect(deletes()).toEqual(['/assets/mask1'])
    painted.children['mask3'] = 0
    painted.cover = 0
    click(q('[data-action="clear"]')); await flush(60)
    expect(deletes()).toEqual(['/assets/mask1', '/assets/mask3'])
  })

  it('does not discard anything while a job is running', async () => {
    useInpaintSource()
    mount(h(EditView, scope())); await flush(20)
    painted.cover = 0.3; painted.seq = 1; paint(); await flush(700)
    liveStore.set({ jobs: { j1: { id: 'j1', state: 'running', op: 'inpaint', modelId: 'm', provider: 'openai', createdAt: 1, updatedAt: 1, assetIds: [], origin: 'ui', attempt: 1 } as never }, connected: false, loaded: true })
    painted.seq = 2; paint(); await flush(700)
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
  })

  it('shows the brush size from the prompt contract and Show / Hide mask toggles the overlay', async () => {
    useInpaintSource({ brush_size: 48 })
    mount(h(EditView, scope())); await flush()
    expect(q('[data-chip="brush"]').textContent).toBe('Brush 48 px')
    expect(q('canvas.svm-mask').getAttribute('data-hidden')).toBeNull()
    click(q('[data-action="mask-toggle"]'))
    expect(q('canvas.svm-mask').getAttribute('data-hidden')).toBe('true')
    expect(q('[data-action="mask-toggle"]').textContent).toBe('Show mask')
  })
})

describe('edit: expand', () => {
  it('growing a side computes the paddings and calls api.expand; the grown image + mask become the inputs, and leaving Expand restores the source', async () => {
    useInpaintSource({ edit_mode: 'expand' })
    mount(h(EditView, scope())); await flush()
    const right = q('[data-side="right"]')
    expect(right.getAttribute('aria-label')).toBe('Grow right')
    key(right, 'ArrowRight', { shiftKey: true }) // +64
    key(right, 'ArrowRight') // +8
    expect(right.getAttribute('aria-valuenow')).toBe('72')
    expect(q('[data-side="right"] .svm-handle-v').textContent).toBe('+72 px')
    expect(q('[data-chip="canvas"]').textContent).toBe('Canvas 1096 × 768')
    expect(calls.some((c) => c.path === '/assets/expand')).toBe(false) // debounced
    await flush(800)
    const expand = calls.find((c) => c.path === '/assets/expand')
    expect(expand?.body).toEqual({ assetId: 'src1', top: 0, right: 72, bottom: 0, left: 0 })
    const inputs = getState().drafts.edit.inputs
    expect(inputs).toContainEqual({ role: 'source', assetId: 'grown1' })
    expect(inputs).toContainEqual({ role: 'mask', assetId: 'gmask1' })
    await flush(40)
    expect(send().disabled).toBe(false)
    // growing again supersedes the first grown pair, which nothing was made from: it is discarded
    painted.seq = 2
    key(right, 'ArrowRight', { shiftKey: true }); await flush(800)
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.path).sort()).toEqual(['/assets/gmask1', '/assets/grown1'])
    // the view still works on the original picture
    expect(q('[data-side="right"]').getAttribute('aria-valuenow')).toBe('136')

    act(() => { updateDraft('edit', { params: { ...getState().drafts.edit.params, edit_mode: 'inpaint' } }) })
    await flush(20)
    expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'src1' }])
  })

  it('a pad of zero sends nothing; arrow keys shrink and Home resets a side', async () => {
    useInpaintSource({ edit_mode: 'expand' })
    mount(h(EditView, scope())); await flush()
    const top = q('[data-side="top"]')
    key(top, 'ArrowUp', { shiftKey: true })
    key(top, 'Home')
    expect(top.getAttribute('aria-valuenow')).toBe('0')
    await flush(800)
    expect(calls.some((c) => c.path === '/assets/expand')).toBe(false)
    expect(q('[data-chip="expand-note"]').textContent).toBe('Drag a handle to grow the canvas.')
  })
})

describe('edit: versions rail', () => {
  const v1 = rec('v1', { op: 'inpaint', source: 'generated', createdAt: 10, prompt: 'sky' })
  const v2 = rec('v2', { op: 'edit', source: 'generated', createdAt: 20, prompt: 'sunset' })
  beforeEach(() => { lineage = { nodes: [SRC, v1, v2], edges: [edge('v1', 'src1'), edge('v2', 'v1')] } })

  it('lists Source, v1, v2; a click shows that version read-only with "Continue from this version", which makes it the source', async () => {
    useInpaintSource()
    mount(h(EditView, scope())); await flush(20)
    const rail = qa('[data-versions] [data-rail-item]')
    expect(rail.map((b) => b.getAttribute('data-label'))).toEqual(['Source', 'v1', 'v2'])
    expect(rail[0]!.getAttribute('data-current')).toBe('true')
    expect(rail[0]!.getAttribute('aria-current')).toBe('true')

    click(rail[1]!)
    await flush()
    expect(qa('[data-versions] [data-rail-item]')[1]!.getAttribute('aria-current')).toBe('true')
    expect(q('.svm-frame img').getAttribute('src')).toContain('/assets/v1/file')
    expect(q('.svm-viewing').textContent).toContain('Viewing v1')
    expect(document.querySelector('canvas.svm-mask')).toBeNull() // not editable
    expect(q('.svm-actions').textContent).toContain('Download')

    click(q('[data-action="continue"]'))
    await flush(20)
    expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'v1' }])
    // the chain is still the same list, now with v1 as the current source
    const after = qa('[data-versions] [data-rail-item]')
    expect(after.map((b) => b.getAttribute('data-label'))).toEqual(['Source', 'v1', 'v2'])
    expect(after[1]!.getAttribute('data-current')).toBe('true')
    expect(document.querySelector('[data-action="continue"]')).toBeNull()
  })

  it('a finished job puts its result on show', async () => {
    useInpaintSource()
    liveStore.set({ jobs: { job9: { id: 'job9', state: 'succeeded', op: 'inpaint', modelId: 'openai:gpt-image', provider: 'openai', createdAt: 1, updatedAt: 2, assetIds: ['v2'], origin: 'ui', attempt: 1 } as never }, connected: false, loaded: true })
    act(() => { getState(); })
    const { setStage } = await import('../../../src/client/page/studio-store.js')
    act(() => { setStage('edit', { jobIds: [], assetIds: ['v2'] }) })
    assetCache.set({ src1: SRC, v1, v2 })
    mount(h(EditView, scope())); await flush(30)
    expect(q('.svm-frame img').getAttribute('src')).toContain('/assets/v2/file')
    expect(qa('[data-versions] [data-rail-item]').find((b) => b.getAttribute('aria-current') === 'true')?.getAttribute('data-label')).toBe('v2')
  })

  it('Send to Enhance puts the shown picture into Enhance and switches mode', async () => {
    useInpaintSource()
    mount(h(EditView, scope())); await flush(20)
    click(q('[data-send="enhance"]'))
    expect(getState().mode).toBe('enhance')
    expect(getState().drafts.enhance.inputs).toEqual([{ role: 'source', assetId: 'src1' }])
    expect(getState().drafts.enhance.op).toBe('upscale')
  })
})

describe('enhance: compare stage', () => {
  const SMALL = rec('e1', { width: 1536, height: 1024, title: 'lion' })
  const BIG = rec('u1', { op: 'upscale', source: 'generated', createdAt: 50, width: 6144, height: 4096, modelId: 'topaz:upscale' })
  beforeEach(() => {
    lineage = { nodes: [SMALL, BIG], edges: [edge('u1', 'e1')] }
    assetCache.set({ e1: SMALL })
    updateDraft('enhance', { inputs: [{ role: 'source', assetId: 'e1' }], op: 'upscale' })
  })
  const view = () => mount(h(EnhanceView, { mode: 'enhance', scope: getState().scope }))

  it('shows the slider with sized labels, then side by side and single through the view toggles', async () => {
    view(); await flush(20)
    expect(q('.dk-compare').getAttribute('data-mode')).toBe('slider')
    expect(q('.dk-compare__tag--before').textContent).toBe('Before · 1536 × 1024')
    expect(q('.dk-compare__tag--after').textContent).toBe('After · 4× · 6144 × 4096')
    expect(q('[role="slider"]').getAttribute('aria-valuenow')).toBe('50')
    key(q('[role="slider"]'), 'ArrowRight')
    expect(q('[role="slider"]').getAttribute('aria-valuenow')).toBe('51')

    click(q('[aria-label="Side by side"]'))
    expect(q('.dk-compare').getAttribute('data-mode')).toBe('side-by-side')
    expect(qa('.dk-compare__caption').map((c) => c.textContent)).toEqual(['Before · 1536 × 1024', 'After · 4× · 6144 × 4096'])
    click(q('[aria-label="Single"]'))
    expect(q('.dk-compare').getAttribute('data-mode')).toBe('single')
    expect(qa('.dk-compare__toggle button').map((b) => b.textContent)).toEqual(['Before · 1536 × 1024', 'After · 4× · 6144 × 4096'])
    click(q('[aria-label="Slider"]'))
    expect(q('.dk-compare').getAttribute('data-mode')).toBe('slider')
  })

  it('wheel zooms around the pointer, the chip shows the percentage of real size, a mode switch returns to fit', async () => {
    view(); await flush(20)
    const imgs = (): HTMLElement[] => qa('.svm-media')
    expect(imgs()[0]!.style.transform).toBe('none')
    const zoomChip = (): string => q('[data-zoom]').textContent ?? ''
    const fitText = zoomChip()
    const wrap = q('.svm-compare-in')
    act(() => { wrap.dispatchEvent(new WheelEvent('wheel', { deltaY: -500, clientX: 100, clientY: 100, bubbles: true, cancelable: true })) })
    expect(imgs()[0]!.style.transform).toMatch(/^translate\(.*\) scale\(/)
    expect(imgs()[1]!.style.transform).toBe(imgs()[0]!.style.transform) // both pictures move together
    expect(zoomChip()).not.toBe(fitText)
    expect(wrap.getAttribute('data-zoomed')).toBe('true')
    click(q('[aria-label="Side by side"]'))
    expect(qa('.svm-media')[0]!.style.transform).toBe('none')
    expect(q('.svm-compare-in').getAttribute('data-zoomed')).toBeNull()
  })

  it('the zoom menu offers Fit and real-size presets', async () => {
    view(); await flush(20)
    click(q('[data-zoom]'))
    await flush()
    const items = qa('[role="menuitem"]').map((i) => i.textContent)
    expect(items).toEqual(['Fit', '50%', '100%', '200%', '400%'])
    click(qa('[role="menuitem"]')[2]!)
    await flush()
    expect(q('[data-zoom]').textContent).toBe('100%')
    expect(qa('.svm-media')[0]!.style.transform).toMatch(/scale\(/)
  })

  it('the rail lists the newest first with its scale and Source last; picking Source shows the source alone', async () => {
    view(); await flush(20)
    expect(qa('[data-versions] [data-rail-item]').map((b) => b.getAttribute('data-label'))).toEqual(['4×', 'Source'])
    click(qa('[data-versions] [data-rail-item]')[1]!)
    await flush()
    expect(document.querySelector('.dk-compare')).toBeNull()
    expect(q('.svm-solo-tag').textContent).toBe('Before · 1536 × 1024')
    expect(q('.svm-hint').textContent).toContain('Pick a scale')
  })

  it('result actions: Download and Send to Edit / Video / Use as reference', async () => {
    view(); await flush(20)
    const actions = q('[data-actions]')
    expect(actions.textContent).toContain('Download')
    expect(qa('[data-send]', actions).map((b) => b.getAttribute('data-send'))).toEqual(['edit', 'video', 'reference'])
    // every "Send to" button carries an icon and an accessible name that survives the icon-only narrow layout
    for (const b of qa('[data-send]', actions)) {
      expect(b.querySelector('svg')).not.toBeNull()
      expect(b.getAttribute('aria-label')).toBe(b.textContent)
    }
    expect(q('[data-send="reference"]', actions).getAttribute('aria-label')).toBe('Use as reference')
    click(q('[data-send="edit"]', actions))
    expect(getState().mode).toBe('edit')
    expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'u1' }])
  })
})

describe('restyle: synchronised players', () => {
  const vid = (id: string, over: Partial<AssetRecord> = {}): AssetRecord => ({ ...baseAsset(id, 'video'), width: 1280, height: 720, durationMs: 6000, hasAudio: true, ...over })
  const SRCV = vid('vid1', { title: 'skyline.mp4', source: 'import' })
  const OUT = vid('rv1', { op: 'restyle', source: 'generated', createdAt: 50, modelId: 'wan:video-edit' })
  const plays: HTMLMediaElement[] = []; const pauses: HTMLMediaElement[] = []
  beforeEach(() => {
    plays.length = 0; pauses.length = 0
    const times = new WeakMap<HTMLMediaElement, number>()
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { configurable: true, get() { return times.get(this) ?? 0 }, set(v: number) { times.set(this, v) } })
    HTMLMediaElement.prototype.play = function play() { plays.push(this); return Promise.resolve() }
    HTMLMediaElement.prototype.pause = function pause() { pauses.push(this) }
    lineage = { nodes: [SRCV, OUT], edges: [edge('rv1', 'vid1', 'video')] }
    assetCache.set({ vid1: SRCV })
    updateDraft('restyle', { inputs: [{ role: 'video', assetId: 'vid1' }], op: 'restyle' })
  })
  const view = () => mount(h(RestyleView, { mode: 'restyle', scope: getState().scope }))

  it('shows source and result side by side with captions, one transport that plays both, scrubs both', async () => {
    view(); await flush(20)
    expect(q('.dk-compare').getAttribute('data-mode')).toBe('side-by-side')
    expect(qa('.dk-compare__caption').map((c) => c.textContent)).toEqual(['Source · skyline.mp4 · 6 s', 'Restyled'].map((t, i) => (i === 1 ? expect.stringContaining('Restyled') : t)))
    const videos = qa<HTMLVideoElement>('video')
    expect(videos).toHaveLength(2)
    expect(videos.find((v) => v.getAttribute('data-role') === 'before')!.muted).toBe(true)

    click(q('[data-action="play"]'))
    expect(plays).toHaveLength(2)
    expect(q('[data-action="play"]').getAttribute('aria-pressed')).toBe('true')
    const scrub = q<HTMLInputElement>('input.svm-scrub')
    act(() => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(scrub, '3'); scrub.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(videos.map((v) => v.currentTime)).toEqual([3, 3])
    pauses.length = 0
    click(q('[data-action="play"]'))
    expect(pauses).toHaveLength(2)
  })

  it('the view toggle switches to slider (both videos stay) and result only (one video); play state follows the new view', async () => {
    view(); await flush(20)
    click(q('[data-action="play"]'))
    click(q('.svm-seg-b[data-mode="slider"]'))
    expect(q('.dk-compare').getAttribute('data-mode')).toBe('slider')
    expect(qa('video')).toHaveLength(2)
    pauses.length = 0
    click(q('.svm-seg-b[data-mode="single"]'))
    expect(q('.dk-compare').getAttribute('data-mode')).toBe('single')
    expect(qa('video')).toHaveLength(1)
    expect(qa('video')[0]!.getAttribute('data-role')).toBe('after')
    expect(pauses).toHaveLength(0) // still playing
    expect(q('[data-action="play"]').getAttribute('aria-pressed')).toBe('true')
    expect(q('.svm-seg-b[data-mode="single"]').getAttribute('aria-pressed')).toBe('true')
  })

  it('actions: Extend sends the result to the Video mode as an extend, Enhance to Enhance', async () => {
    view(); await flush(20)
    expect(qa('[data-actions] [data-send]').map((b) => b.getAttribute('data-send'))).toEqual(['extend', 'enhance'])
    click(q('[data-send="extend"]'))
    expect(getState().mode).toBe('video')
    expect(getState().drafts.video.op).toBe('extend')
    expect(getState().drafts.video.inputs).toEqual([{ role: 'video', assetId: 'rv1' }])
  })
})

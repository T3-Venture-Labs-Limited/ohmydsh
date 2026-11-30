// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, click, fire, h, key, mount, q, qa, type } from '../../kit/helpers.ts'
import { installMemoryStorage } from '../page/helpers.js'
import { PromptBox } from '../../../src/client/prompt/index.js'
import { getState, resetStudioStore, updateDraft, setScope, type MakeMode } from '../../../src/client/page/studio-store.js'
import { assetCache } from '../../../src/client/workbench/gallery-data.js'
import { modelsStore } from '../../../src/client/workbench/live.js'
import { ALL_CONFIGURED, asset, IMAGE_MODELS, VIDEO_MODELS } from './fixtures.js'

interface Call { method: string; path: string; body?: unknown }
let calls: Call[]
let estimateUsd: number | undefined
let estimateExtra: Record<string, unknown>

function stubFetch(): void {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace('/plugins/dsh-studio/v2', '')
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body
    calls.push({ method, path, body })
    const ok = (data: unknown, status = 200): Response => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
    if (path === '/estimate') return ok({ ok: true, configured: true, issues: [], ...(estimateUsd === undefined ? {} : { estimateUsd }), ...estimateExtra })
    if (path === '/jobs' && method === 'POST') return ok({ job: { id: 'job_1', state: 'queued', op: 'generate', modelId: 'x', provider: 'google', createdAt: 1, updatedAt: 1, assetIds: [], origin: 'ui', attempt: 1 } }, 202)
    if (path.startsWith('/assets/import')) return ok({ asset: asset('uploaded1') })
    if (path.startsWith('/assets?')) return ok({ items: [asset('recent001'), asset('recent002')], total: 2 })
    const m = /^\/assets\/([^/?]+)$/.exec(path)
    if (m !== null) return ok({ asset: asset(m[1]!), parents: [], children: [] })
    return ok({})
  }))
}

const flush = async (ms = 0): Promise<void> => { await act(async () => { await new Promise((r) => setTimeout(r, ms)) }) }
const textarea = (): HTMLTextAreaElement => q<HTMLTextAreaElement>('textarea.svp-input')
const chip = (name: RegExp): HTMLElement | undefined => qa('.svp-chips button, .svp-chips [role="switch"], .svp-chips [role="spinbutton"]').find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))
const chipLabels = (): string[] => qa('.svp-chips > *').map((el) => el.getAttribute('aria-label') ?? el.textContent ?? '')
const send = (): HTMLButtonElement => q<HTMLButtonElement>('button[data-send]')
const estimateCalls = (): Call[] => calls.filter((c) => c.path === '/estimate')

function setModels(list = [...IMAGE_MODELS, ...VIDEO_MODELS], configured: Record<string, boolean> = ALL_CONFIGURED): void {
  modelsStore.set({ status: 'ready', models: list, configured })
}
function render(mode: MakeMode = 'image', props: Record<string, unknown> = {}): void { mount(h(PromptBox, { mode, ...props })) }

beforeEach(() => {
  installMemoryStorage(); resetStudioStore(); calls = []; estimateUsd = 0.0336; estimateExtra = {}
  assetCache.set({}); stubFetch(); setModels()
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('shell', () => {
  it('is the composer card: data-composer-card, 34px send, 28px plus, toolbar of chips', () => {
    render('image', { variant: 'hero' })
    expect(q('.svp-card').hasAttribute('data-composer-card')).toBe(true)
    expect(q('.svp').getAttribute('data-variant')).toBe('hero')
    expect(q('.svp-chips').getAttribute('role')).toBe('toolbar')
    expect(q('.svp-plus').getAttribute('aria-label')).toBe('Add an image or video')
    expect(send().getAttribute('aria-label')).toBe('Generate')
    expect(document.querySelector('style[data-plugin="dsh-studio-prompt"]')).not.toBeNull()
    expect(q('.svp-hint-line').textContent).toContain('Shift')
  })
  it('uses the placeholder of each mode, or the one passed in', () => {
    const expected: Record<MakeMode, string> = { image: 'Describe an image…', video: 'Describe the shot…', edit: 'Describe the change…', enhance: 'Optional: describe details to add', restyle: 'Describe the new look…' }
    for (const mode of Object.keys(expected) as MakeMode[]) {
      cleanup(); render(mode)
      expect(textarea().placeholder).toBe(expected[mode])
    }
    cleanup(); render('image', { placeholder: 'Custom' })
    expect(textarea().placeholder).toBe('Custom')
  })
})

describe('capability gating', () => {
  it('image: Grok shows aspect + count + style + reference + params; a model with neither shows only style/reference/params', async () => {
    updateDraft('image', { modelId: 'grok-sub:grok-imagine' })
    render('image'); await flush()
    expect(chipLabels()).toEqual(['Model: Grok Imagine', 'Aspect ratio: 1:1', 'Images per run: ×1', 'Style: No style', 'Reference', 'More settings'])
    act(() => { updateDraft('image', { modelId: 'openai:gpt-image' }) })
    expect(chipLabels()).toEqual(['Model: GPT Image 2.6', 'Images per run: ×1', 'Style: No style', 'Reference', 'More settings'])
    act(() => { updateDraft('image', { modelId: 'replicate:flux-schnell' }) }) // no i2i: reference disabled
    expect((chip(/^Reference/) as HTMLButtonElement).disabled).toBe(true)
  })
  it('video: duration stepper, aspect, resolution and audio come from the specs', async () => {
    updateDraft('video', { modelId: 'google:veo' })
    render('video'); await flush()
    expect(chipLabels()).toEqual(['Model: Veo 3.1 Fast', '', '6 s', 'Aspect ratio: 16:9', 'Resolution: 720p', 'Audio', 'More settings'])
    expect(q('[role="spinbutton"]').getAttribute('aria-valuetext')).toBe('6 s')
    expect(q('[role="switch"]').getAttribute('aria-checked')).toBe('true')
    // a text-to-video-only model has no audio/aspect chips
    act(() => { updateDraft('video', { modelId: 'replicate:t2v-only' }) })
    expect(qa('.svp-chips [role="switch"]')).toHaveLength(0)
  })
  it('edit: segmented Edit|Inpaint|Expand sets the op; Brush and Strength only while masking', async () => {
    updateDraft('edit', { modelId: 'openai:gpt-image' })
    render('edit'); await flush()
    expect(qa('[role="tab"]').map((t) => t.textContent)).toEqual(['Edit', 'Inpaint', 'Expand'])
    expect(chip(/^Brush/)).toBeUndefined()
    click(qa('[role="tab"]')[1]!)
    expect(getState().drafts.edit.op).toBe('inpaint')
    expect(getState().drafts.edit.params['edit_mode']).toBe('inpaint')
    await flush()
    expect(chip(/^Brush/)).toBeDefined()
    expect(chip(/^Strength/)).toBeDefined()
    click(qa('[role="tab"]')[2]!)
    expect(getState().drafts.edit.params['edit_mode']).toBe('expand')
    expect(getState().drafts.edit.op).toBe('inpaint')
  })
  it('enhance: scale segmented and creativity only when the model has them', async () => {
    const up = { ...IMAGE_MODELS[0]!, id: 'replicate:topaz', provider: 'replicate' as const, label: 'Topaz', capabilities: ['upscale-image' as const], params: [{ key: 'upscale_factor', label: 'Factor', type: 'enum' as const, values: ['2x', '4x'], default: '2x' }, { key: 'creativity', label: 'Creativity', type: 'number' as const, min: 0, max: 1, default: 0.35 }] }
    setModels([up], { replicate: true })
    updateDraft('enhance', { inputs: [{ role: 'source', assetId: 'src00001' }] })
    render('enhance'); await flush()
    expect(qa('[role="tab"]').map((t) => t.textContent)).toEqual(['2×', '4×'])
    expect(chip(/^Creativity/)?.textContent).toContain('35%')
    expect(getState().drafts.enhance.op).toBe('upscale')
    act(() => { click(qa('[role="tab"]')[1]!) })
    expect(getState().drafts.enhance.params['upscale_factor']).toBe('4x')
  })
  it('restyle: strength and keep motion show only for a model that declares them', async () => {
    const wan = { ...VIDEO_MODELS[0]!, id: 'replicate:wan', label: 'Wan', capabilities: ['v2v' as const], params: [enumSpec2('resolution'), { key: 'keep_motion', label: 'Keep motion', type: 'boolean' as const, default: true }, { key: 'strength', label: 'Strength', type: 'number' as const, min: 0, max: 1, default: 0.7 }] }
    setModels([wan], { replicate: true })
    render('restyle'); await flush()
    expect(chip(/^Strength/)?.textContent).toContain('70%')
    expect(qa('[role="switch"]').map((s) => s.getAttribute('aria-label'))).toEqual(['Keep motion'])
    setModels([{ ...wan, params: [] }], { replicate: true })
    await flush()
  })
})
function enumSpec2(key: string) { return { key, label: key, type: 'enum' as const, values: ['720p', '1080p'], default: '720p' } }

describe('model picker', () => {
  const open = async (): Promise<HTMLElement> => { click(chip(/^Model:/)!); await flush(); return q('.dk-popover') }
  const rows = (): HTMLElement[] => qa('.dk-popover [role="option"]')

  it('lists only models that can do the mode, grouped, de-duplicated, with Included, prices and Add key', async () => {
    setModels(undefined, { ...ALL_CONFIGURED, openai: false })
    render('image'); await flush()
    const pop = await open()
    expect(qa('.dk-combo__group', pop).map((g) => g.textContent)).toEqual(['Subscriptions', 'Google', 'OpenAI', 'Replicate'])
    const names = rows().map((r) => q('.svp-mname span', r).textContent)
    expect(names.filter((n) => n === 'Nano Banana 2.1')).toHaveLength(1)
    expect(names).not.toContain('Veo 3.1 Fast')
    expect(pop.textContent).toContain('Included')
    expect(pop.textContent).toContain('≈ $0.034')
    expect(pop.textContent).toContain('also on OpenRouter')
    const gpt = rows().find((r) => r.textContent?.includes('GPT Image 2.6'))!
    expect(gpt.querySelector('.svp-addkey')?.textContent).toBe('Add key')
    expect(gpt.querySelector('[data-nokey]')).not.toBeNull()
  })
  it('filters by search and picks with Enter; the choice is stored per mode', async () => {
    render('image'); await flush()
    await open()
    type(q<HTMLInputElement>('.dk-popover input[role="combobox"]'), 'flux')
    expect(rows().map((r) => q('.svp-mname span', r).textContent)).toEqual(['FLUX Schnell'])
    key(q('.dk-popover input[role="combobox"]'), 'Enter')
    // Replicate is not configured here: choosing it opens settings instead of selecting
    expect(getState().drafts.image.modelId).not.toBe('replicate:flux-schnell')
    await open()
    type(q<HTMLInputElement>('.dk-popover input[role="combobox"]'), 'gpt image')
    key(q('.dk-popover input[role="combobox"]'), 'Enter')
    expect(getState().drafts.image.modelId).toBe('openai:gpt-image')
    expect(getState().drafts.video.modelId).toBeUndefined()
  })
  it('an Add key row opens Studio settings through the top bar gear', async () => {
    const gear = document.createElement('button'); gear.setAttribute('data-studio-settings', ''); const spy = vi.fn(); gear.addEventListener('click', spy); document.body.append(gear)
    setModels(undefined, { ...ALL_CONFIGURED, replicate: false })
    render('image'); await flush(); await open()
    click(rows().find((r) => r.textContent?.includes('FLUX Schnell'))!)
    expect(spy).toHaveBeenCalledTimes(1)
    gear.remove()
  })
  it('video mode only offers video models; a start frame narrows to image-to-video models', async () => {
    render('video'); await flush(); await open()
    expect(rows().map((r) => q('.svp-mname span', r).textContent).sort()).toEqual(['T2V Only', 'Veo 3.1 Fast'].sort())
    key(q('.dk-popover input[role="combobox"]'), 'Escape')
    await flush()
    act(() => { updateDraft('video', { inputs: [{ role: 'startFrame', assetId: 'start001' }] }) })
    await open()
    expect(rows().map((r) => q('.svp-mname span', r).textContent)).toEqual(['Veo 3.1 Fast'])
  })
  it('remembers the last model per mode and falls back when it is no longer offered', async () => {
    updateDraft('video', { modelId: 'google:retired' })
    render('video'); await flush()
    expect(getState().drafts.video.modelId).toBe('google:veo') // the stored model is gone: the best usable one is chosen
    act(() => { updateDraft('video', { modelId: 'google:retired-2' }) }); await flush()
    expect(getState().drafts.video.modelId).toBe('google:veo')
  })
})

describe('estimate and cost chip', () => {
  it('debounces: one request after 350ms of quiet, never on typing', async () => {
    updateDraft('image', { modelId: 'google:nano-banana-2' })
    vi.useFakeTimers()
    render('image')
    await act(async () => { await vi.advanceTimersByTimeAsync(400) })
    expect(estimateCalls()).toHaveLength(1)
    type(textarea(), 'a cat'); type(textarea(), 'a cat on a mat')
    await act(async () => { await vi.advanceTimersByTimeAsync(600) })
    expect(estimateCalls()).toHaveLength(1) // the prompt is not part of the estimate
    act(() => { updateDraft('image', { params: { aspect_ratio: '3:2' } }) })
    await act(async () => { await vi.advanceTimersByTimeAsync(200) })
    act(() => { updateDraft('image', { params: { aspect_ratio: '16:9' } }) })
    await act(async () => { await vi.advanceTimersByTimeAsync(200) })
    expect(estimateCalls()).toHaveLength(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(300) })
    expect(estimateCalls()).toHaveLength(2)
    expect((estimateCalls()[1]!.body as { params: Record<string, unknown> }).params['aspect_ratio']).toBe('16:9')
    expect(estimateCalls()[1]!.body).not.toHaveProperty('prompt')
  })
  it('shows ≈ $x (times the count), Included for subscriptions, Add a key when the provider has none', async () => {
    updateDraft('image', { modelId: 'google:nano-banana-2', params: { n: 4 } })
    render('image'); await flush(400)
    expect(q('[data-cost]').textContent).toBe('≈ $0.13')
    act(() => { updateDraft('image', { modelId: 'grok-sub:grok-imagine' }) }); await flush(400)
    expect(q('[data-cost]').textContent).toBe('Included')
    cleanup(); setModels(undefined, { ...ALL_CONFIGURED, google: false }); updateDraft('image', { modelId: 'google:nano-banana-2' })
    render('image'); await flush(400)
    expect(q('button.svp-cost').textContent).toBe('Add a key')
  })
  it('shows validation issues from the estimate above the chips and blocks send', async () => {
    updateDraft('image', { modelId: 'google:nano-banana-2', prompt: 'a cat' })
    estimateExtra = { ok: false, issues: [{ path: 'params.seed', message: 'Seed must be an integer' }, { path: 'provider', message: 'not configured' }] }
    render('image'); await flush(400)
    expect(q('.svp-hints').textContent).toContain('Seed must be an integer')
    expect(q('.svp-hints').textContent).not.toContain('not configured')
    expect(send().disabled).toBe(true)
  })
})

describe('keyboard and send', () => {
  it('Enter generates, Shift+Enter does not, IME confirmation does not', async () => {
    updateDraft('image', { modelId: 'google:nano-banana-2' })
    render('image'); await flush(400)
    type(textarea(), 'a cat')
    expect(send().disabled).toBe(false)
    key(textarea(), 'Enter', { shiftKey: true })
    key(textarea(), 'Enter', { isComposing: true })
    await flush()
    expect(calls.filter((c) => c.path === '/jobs')).toHaveLength(0)
    key(textarea(), 'Enter')
    await flush()
    expect(calls.filter((c) => c.path === '/jobs')).toHaveLength(1)
  })
  it('send stays disabled until the box is valid and does nothing then', async () => {
    updateDraft('image', { modelId: 'google:nano-banana-2' })
    render('image'); await flush(400)
    expect(send().disabled).toBe(true)
    key(textarea(), 'Enter')
    await flush()
    expect(calls.filter((c) => c.path === '/jobs')).toHaveLength(0)
  })
  it('posts op/model/params/inputs/prompt with the scope session, points the stage at the job, keeps the prompt and refocuses', async () => {
    updateDraft('image', { modelId: 'google:nano-banana-2', params: { aspect_ratio: '16:9', n: 2, style_id: '' } })
    act(() => { setScope({ source: 'bridge', sessionId: 'sess-123', workspaceRoot: '/w' }) })
    render('image'); await flush(400)
    type(textarea(), 'a cat')
    click(send()); await flush()
    const job = calls.find((c) => c.path === '/jobs')!
    expect(job.body).toEqual({ op: 'generate', modelId: 'google:nano-banana-2', prompt: 'a cat', inputs: {}, params: { aspect_ratio: '16:9', n: 2, resolution: '1K' }, sessionId: 'sess-123' })
    expect(getState().stage.image).toEqual({ jobIds: ['job_1'], assetIds: [] })
    expect(getState().drafts.image.prompt).toBe('a cat')
    expect(document.activeElement).toBe(textarea())
    expect(send().disabled).toBe(false)
  })
  it('omits sessionId with no scope and shows a failed submit inline', async () => {
    updateDraft('image', { modelId: 'google:nano-banana-2', prompt: 'a cat' })
    render('image'); await flush(400)
    click(send()); await flush()
    expect(calls.find((c) => c.path === '/jobs')!.body).not.toHaveProperty('sessionId')
    cleanup(); calls = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/jobs') ? new Response(JSON.stringify({ error: 'unknown-session', message: 'The host does not know this session' }), { status: 400 }) : new Response(JSON.stringify({ ok: true, configured: true, issues: [] })))))
    render('image'); await flush(400)
    click(send()); await flush()
    expect(q('.svp-hints [role="alert"]').textContent).toContain('The host does not know this session')
    expect(getState().drafts.image.prompt).toBe('a cat')
  })
  it('"/" focuses the prompt when nothing is focused', async () => {
    render('image'); await flush()
    const e = new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true })
    fire(window, e)
    expect(document.activeElement).toBe(textarea())
    expect(e.defaultPrevented).toBe(true)
  })
  it('Escape on a chip returns focus to the prompt', async () => {
    render('image'); await flush()
    const style = chip(/^Style/)!
    style.focus()
    key(style, 'Escape')
    expect(document.activeElement).toBe(textarea())
  })
})

describe('drafts per mode', () => {
  it('keeps text and params when switching modes and back', async () => {
    updateDraft('image', { modelId: 'google:nano-banana-2' })
    const view = mount(h(PromptBox, { mode: 'image' })); await flush()
    type(textarea(), 'a cat')
    view.render(h(PromptBox, { mode: 'video' })); await flush()
    expect(textarea().value).toBe('')
    type(textarea(), 'a drone shot')
    view.render(h(PromptBox, { mode: 'image' })); await flush()
    expect(textarea().value).toBe('a cat')
    expect(getState().drafts.video.prompt).toBe('a drone shot')
  })
})

describe('attachments', () => {
  const tiles = (): HTMLElement[] => qa('.svp-tilewrap')
  it('video: start frame tile, end frame disabled until a start frame is set, then enabled', async () => {
    updateDraft('video', { modelId: 'google:veo' })
    render('video'); await flush()
    expect(tiles().map((t) => t.dataset['slot'])).toEqual(['start', 'end', 'reference'])
    const end = q<HTMLButtonElement>('[data-slot="end"] button')
    expect(end.disabled).toBe(true)
    expect(end.getAttribute('aria-label')).toContain('Add a start frame first')
    act(() => { updateDraft('video', { inputs: [{ role: 'startFrame', assetId: 'start001' }] }) }); await flush()
    expect(q<HTMLButtonElement>('[data-slot="end"] button').disabled).toBe(false)
    expect(q('[data-slot="start"] img').getAttribute('src')).toContain('/assets/start001/thumb')
    // removing the start frame clears an end frame that depended on it
    act(() => { updateDraft('video', { inputs: [{ role: 'startFrame', assetId: 'start001' }, { role: 'endFrame', assetId: 'end0001' }] }) }); await flush()
    click(q('[data-slot="start"] .svp-tile-x'))
    expect(getState().drafts.video.inputs).toEqual([])
  })
  it('a model without an end frame hides the End frame tile; text-only models show no tiles', async () => {
    const noEnd = { ...VIDEO_MODELS[0]!, id: 'google:veo-lite', label: 'Veo Lite', capabilities: ['t2v' as const, 'i2v' as const] }
    setModels([noEnd], ALL_CONFIGURED)
    render('video'); await flush()
    expect(tiles().map((t) => t.dataset['slot'])).toEqual(['start', 'reference'])
  })
  it('edit: an empty Source image tile is always there and send needs it', async () => {
    updateDraft('edit', { modelId: 'openai:gpt-image', prompt: 'make it pink' })
    render('edit'); await flush(400)
    expect(tiles().map((t) => t.dataset['slot'])).toEqual(['source'])
    expect(send().disabled).toBe(true)
    expect(q('.svp-hints').textContent).toContain('Add source image')
    act(() => { updateDraft('edit', { inputs: [{ role: 'source', assetId: 'src00001' }] }) }); await flush(400)
    expect(send().disabled).toBe(false)
  })
  it('Paste in the prompt uploads the image and fills the first open slot; a model that takes no references refuses', async () => {
    updateDraft('image', { modelId: 'google:nano-banana-2' })
    render('image'); await flush()
    const file = new File(['x'], 'shot.png', { type: 'image/png' })
    const pasteEvent = (): Event => { const e = new Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData?: unknown }; e.clipboardData = { files: [file], types: ['Files'], getData: () => '' }; return e }
    fire(textarea(), pasteEvent()); await flush()
    expect(calls.some((c) => c.path.startsWith('/assets/import'))).toBe(true)
    expect(getState().drafts.image.inputs).toEqual([{ role: 'reference', assetId: 'uploaded1' }])
    expect(tiles().map((t) => t.dataset['slot'])).toEqual(['reference', 'reference'])
    cleanup(); resetStudioStore(); calls = []
    updateDraft('image', { modelId: 'replicate:flux-schnell' }); setModels(undefined, { ...ALL_CONFIGURED, replicate: true })
    render('image'); await flush()
    fire(textarea(), pasteEvent()); await flush()
    expect(calls.some((c) => c.path.startsWith('/assets/import'))).toBe(false)
    expect(q('.svp-hints').textContent).toContain('takes no reference images')
  })
  it('the + button opens a picker with Upload, Paste and recent assets; picking one fills the slot', async () => {
    updateDraft('edit', { modelId: 'openai:gpt-image' })
    render('edit'); await flush()
    click(q('.svp-plus')); await flush()
    expect(qa('.dk-popover [role="menuitem"]').map((i) => i.textContent)).toEqual(['Add source image', 'Add reference']) // two open slots: choose one
    click(qa('.dk-popover [role="menuitem"]')[0]!); await flush()
    expect(q('.dk-popover').textContent).toContain('Upload from computer')
    expect(q('.dk-popover').textContent).toContain('Paste from clipboard')
    const picks = qa('.svp-pick'); expect(picks).toHaveLength(2)
    click(picks[0]!); await flush()
    expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'recent001' }])
    expect(document.querySelector('.dk-popover')).toBeNull()
  })
  it('a dragged gallery asset dropped on the card lands in the first open slot', async () => {
    updateDraft('edit', { modelId: 'openai:gpt-image' })
    render('edit'); await flush()
    const drop = new Event('drop', { bubbles: true, cancelable: true }) as Event & { dataTransfer?: unknown }
    drop.dataTransfer = { types: ['application/x-studio-asset'], getData: (t: string) => (t === 'application/x-studio-asset' ? 'dragged01' : ''), files: [] }
    fire(q('.svp-card'), drop); await flush()
    expect(getState().drafts.edit.inputs).toEqual([{ role: 'source', assetId: 'dragged01' }])
  })
})

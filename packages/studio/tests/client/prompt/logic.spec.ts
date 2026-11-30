import { describe, expect, it } from 'vitest'
import type { ModeDraft } from '../../../src/client/page/studio-store.js'
import { blockerFor, buildBody, composePrompt, editModeOf, estimateTotal, neededCapabilities, pruneParams, requestParams, resolveMode, slotsFor, withoutAsset, withSlotAssets } from '../../../src/client/prompt/logic.js'
import { badgesFor, candidateModels, defaultModel, formatUsd, labelKey, pickerEntries, priceLabel } from '../../../src/client/prompt/models.js'
import { aspectValues, countRange, durationSteps, ratioBox, scaleOptions } from '../../../src/client/prompt/params.js'
import { ALL_CONFIGURED, asset, enumSpec, IMAGE_MODELS, model, VIDEO_MODELS } from './fixtures.js'

const draft = (over: Partial<ModeDraft> = {}): ModeDraft => ({ prompt: '', params: {}, inputs: [], ...over })
const none = (): undefined => undefined

describe('resolveMode', () => {
  it('derives op and kind from mode and inputs, not from a stale draft.op', () => {
    expect(resolveMode('image', draft(), none)).toEqual({ op: 'generate', kind: 'image' })
    expect(resolveMode('video', draft({ op: 'animate' }), none)).toEqual({ op: 'generate', kind: 'video' })
    expect(resolveMode('video', draft({ inputs: [{ role: 'startFrame', assetId: 'a' }] }), none)).toEqual({ op: 'animate', kind: 'video' })
    expect(resolveMode('video', draft({ inputs: [{ role: 'video', assetId: 'v' }] }), none)).toEqual({ op: 'extend', kind: 'video' })
    expect(resolveMode('edit', draft(), none).op).toBe('edit')
    expect(resolveMode('edit', draft({ op: 'inpaint' }), none).op).toBe('inpaint')
    expect(resolveMode('edit', draft({ params: { edit_mode: 'expand' } }), none).op).toBe('inpaint')
    expect(resolveMode('restyle', draft(), none)).toEqual({ op: 'restyle', kind: 'video' })
  })
  it('enhance follows the kind of its source', () => {
    expect(resolveMode('enhance', draft({ inputs: [{ role: 'source', assetId: 'i' }] }), (id) => asset(id)).kind).toBe('image')
    expect(resolveMode('enhance', draft({ inputs: [{ role: 'source', assetId: 'v' }] }), (id) => asset(id, 'video')).kind).toBe('video')
    expect(resolveMode('enhance', draft({ inputs: [{ role: 'video', assetId: 'v' }] }), none).kind).toBe('video')
  })
  it('edit mode falls back to draft.op when edit_mode is unset', () => {
    expect(editModeOf({ op: 'inpaint', params: {} })).toBe('inpaint')
    expect(editModeOf({ params: { edit_mode: 'expand' } })).toBe('expand')
    expect(editModeOf({ params: { edit_mode: 'nope' } })).toBe('edit')
  })
})

describe('capabilities and model filtering', () => {
  it('maps op + inputs to the needed capabilities', () => {
    expect(neededCapabilities('image', 'generate', { refs: false, start: false, end: false })).toEqual(['t2i'])
    expect(neededCapabilities('image', 'generate', { refs: true, start: false, end: false })).toEqual(['i2i'])
    expect(neededCapabilities('image', 'inpaint', { refs: false, start: false, end: false })).toEqual(['inpaint'])
    expect(neededCapabilities('video', 'generate', { refs: false, start: true, end: true })).toEqual(['first-last-frame'])
    expect(neededCapabilities('video', 'animate', { refs: false, start: true, end: false })).toEqual(['i2v'])
    expect(neededCapabilities('video', 'upscale', { refs: false, start: false, end: false })).toEqual(['upscale-video'])
  })
  it('keeps only models of the kind with every needed capability, never deprecated ones', () => {
    const list = [...IMAGE_MODELS, ...VIDEO_MODELS, model({ id: 'openai:old', label: 'Old', deprecated: true })]
    expect(candidateModels(list, 'image', ['inpaint']).map((m) => m.label)).toEqual(['GPT Image 2.6'])
    expect(candidateModels(list, 'video', ['i2v']).map((m) => m.label)).toEqual(['Veo 3.1 Fast'])
    expect(candidateModels(list, 'image', ['t2i']).map((m) => m.label)).not.toContain('Old')
  })
})

describe('param helpers', () => {
  const veo = VIDEO_MODELS[0]!
  it('reads aspect values, count range (capped at 4) and durations', () => {
    expect(aspectValues(IMAGE_MODELS[0]!.params)).toEqual(['1:1', '3:2', '16:9', '9:16'])
    expect(aspectValues([])).toBeUndefined()
    expect(countRange([{ key: 'n', label: 'n', type: 'integer', min: 1, max: 10 }])).toEqual({ min: 1, max: 4 })
    expect(countRange([{ key: 'n', label: 'n', type: 'integer', min: 1, max: 1 }])).toBeUndefined()
    expect(durationSteps(veo.params)?.steps).toEqual([3, 4, 5, 6, 7, 8])
    expect(durationSteps(VIDEO_MODELS[1]!.params)).toEqual({ steps: [3, 5, 8], asString: true })
  })
  it('offers 2×/4× from an enum or a numeric range', () => {
    expect(scaleOptions([enumSpec('upscale_factor', ['2x', '4x', '6x'])])?.options.map((o) => o.label)).toEqual(['2×', '4×', '6×'])
    expect(scaleOptions([{ key: 'upscale_factor', label: 'f', type: 'number', min: 1, max: 4 }])?.options.map((o) => o.value)).toEqual([2, 4])
    expect(scaleOptions([enumSpec('desired_increase', ['2', '4'])])).toEqual({ key: 'desired_increase', options: [{ value: '2', label: '2×' }, { value: '4', label: '4×' }] })
  })
  it('draws ratio shapes with the long side fixed', () => {
    expect(ratioBox('16:9', 20)).toEqual({ w: 20, h: 11 })
    expect(ratioBox('9:16', 20)).toEqual({ w: 11, h: 20 })
    expect(ratioBox('auto', 20)).toEqual({ w: 20, h: 20 })
  })
})

describe('slots', () => {
  const veo = VIDEO_MODELS[0]!
  it('video: end frame exists only for first-last-frame models and is disabled until a start frame is set', () => {
    const empty = slotsFor('video', 'generate', veo, draft())
    expect(empty.map((s) => s.id)).toEqual(['start', 'end', 'reference'])
    expect(empty.find((s) => s.id === 'end')?.disabled).toBe('endNeedsStart')
    const withStart = slotsFor('video', 'animate', veo, draft({ inputs: [{ role: 'startFrame', assetId: 'a' }] }))
    expect(withStart.find((s) => s.id === 'end')?.disabled).toBeUndefined()
    expect(slotsFor('video', 'generate', VIDEO_MODELS[1]!, draft()).map((s) => s.id)).toEqual([]) // text-to-video only: nothing to attach
  })
  it('image: references are disabled for a model without i2i', () => {
    expect(slotsFor('image', 'generate', IMAGE_MODELS[3]!, draft())[0]!.disabled).toBe('noRefs')
    expect(slotsFor('image', 'generate', IMAGE_MODELS[1]!, draft())[0]!.disabled).toBeUndefined()
  })
  it('edit needs a source; inpaint adds a mask slot; enhance takes image or video', () => {
    expect(slotsFor('edit', 'edit', IMAGE_MODELS[4]!, draft()).map((s) => s.id)).toEqual(['source', 'reference'])
    expect(slotsFor('edit', 'inpaint', IMAGE_MODELS[4]!, draft()).map((s) => s.id)).toEqual(['source', 'mask'])
    const enhance = slotsFor('enhance', 'upscale', undefined, draft())[0]!
    expect(enhance.accepts).toBe('media')
    expect(withSlotAssets(draft(), enhance, [asset('v', 'video')])).toEqual([{ role: 'video', assetId: 'v' }])
  })
  it('single slots replace, multi slots append up to max, removing the start frame clears the end frame', () => {
    const [start, end] = slotsFor('video', 'generate', veo, draft())
    let d = draft({ inputs: withSlotAssets(draft(), start!, [asset('s1')]) })
    d = draft({ inputs: withSlotAssets(d, start!, [asset('s2')]) })
    expect(d.inputs).toEqual([{ role: 'startFrame', assetId: 's2' }])
    d = draft({ inputs: [...d.inputs, ...withSlotAssets(d, end!, [asset('e1')]).slice(1)] })
    expect(d.inputs.map((i) => i.role)).toEqual(['startFrame', 'endFrame'])
    expect(withoutAsset(d, start!)).toEqual([])
    const ref = { ...slotsFor('image', 'generate', IMAGE_MODELS[0]!, draft())[0]!, max: 2 }
    expect(withSlotAssets(draft(), ref, [asset('a'), asset('b'), asset('c')]).map((i) => i.assetId)).toEqual(['a', 'b'])
    expect(withSlotAssets(draft(), start!, [asset('v', 'video')])).toEqual([])
  })
})

describe('validity and request body', () => {
  const grok = IMAGE_MODELS[0]!
  const slots = slotsFor('image', 'generate', grok, draft())
  it('explains what is missing, in order', () => {
    const base = { op: 'generate' as const, slots, draft: draft(), prompt: '', configured: ALL_CONFIGURED }
    expect(blockerFor({ ...base, model: undefined })?.kind).toBe('model')
    expect(blockerFor({ ...base, model: IMAGE_MODELS[3]!, prompt: 'x' })?.kind).toBe('key')
    expect(blockerFor({ ...base, model: grok })?.kind).toBe('prompt')
    expect(blockerFor({ ...base, model: grok, prompt: 'a cat' })).toBeUndefined()
    const edit = slotsFor('edit', 'inpaint', IMAGE_MODELS[4]!, draft())
    expect(blockerFor({ ...base, op: 'inpaint', model: IMAGE_MODELS[4]!, slots: edit, prompt: 'x' })?.kind).toBe('input')
    expect(blockerFor({ ...base, op: 'inpaint', model: IMAGE_MODELS[4]!, slots: edit, prompt: 'x', draft: draft({ inputs: [{ role: 'source', assetId: 's' }] }) })?.kind).toBe('mask')
    expect(blockerFor({ ...base, op: 'upscale', model: grok, slots: slotsFor('enhance', 'upscale', grok, draft()), draft: draft({ inputs: [{ role: 'source', assetId: 's' }] }) })).toBeUndefined()
  })
  it('sends only the model’s own params, the negative prompt as negativePrompt, inputs by role, and sessionId only with a scope', () => {
    const d = draft({ prompt: ' a cat ', params: { aspect_ratio: '16:9', n: 2, brush_size: 40, edit_mode: 'inpaint', style_id: 'nope', negative_prompt: ' blur ', bogus: 'x' }, inputs: [{ role: 'reference', assetId: 'ref12345' }] })
    const body = buildBody({ mode: 'image', op: 'generate', kind: 'image', model: grok, draft: d, scope: { source: 'bridge', sessionId: 's-1' } }, { withSession: true })
    expect(body).toEqual({ op: 'generate', modelId: 'grok-sub:grok-imagine', prompt: 'a cat', negativePrompt: 'blur', inputs: { references: [{ assetId: 'ref12345' }] }, params: { aspect_ratio: '16:9', n: 2 }, sessionId: 's-1' })
    expect(buildBody({ mode: 'image', op: 'generate', kind: 'image', model: grok, draft: d, scope: { source: 'none' } }, { withSession: true })).not.toHaveProperty('sessionId')
    expect(buildBody({ mode: 'image', op: 'generate', kind: 'image', model: grok, draft: d, scope: { source: 'picked' } }, { withSession: true })).not.toHaveProperty('sessionId')
    expect(buildBody({ mode: 'image', op: 'generate', kind: 'image', model: grok, draft: d, scope: { source: 'bridge', sessionId: 's-1' } }, { withSession: false })).not.toHaveProperty('sessionId')
  })
  it('builds inputs per mode', () => {
    const veo = VIDEO_MODELS[0]!
    const v = draft({ prompt: 'p', inputs: [{ role: 'startFrame', assetId: 'start111' }, { role: 'endFrame', assetId: 'end11111' }] })
    expect(buildBody({ mode: 'video', op: 'animate', kind: 'video', model: veo, draft: v }, { withSession: false })['inputs']).toEqual({ firstFrame: { assetId: 'start111' }, lastFrame: { assetId: 'end11111' } })
    const e = draft({ prompt: 'p', inputs: [{ role: 'source', assetId: 'src11111' }, { role: 'mask', assetId: 'mask1111' }] })
    expect(buildBody({ mode: 'edit', op: 'inpaint', kind: 'image', model: IMAGE_MODELS[4]!, draft: e }, { withSession: false })['inputs']).toEqual({ source: { assetId: 'src11111' }, mask: { assetId: 'mask1111' } })
    expect(buildBody({ mode: 'edit', op: 'edit', kind: 'image', model: IMAGE_MODELS[4]!, draft: e }, { withSession: false })['inputs']).toEqual({ source: { assetId: 'src11111' } })
    const h = draft({ inputs: [{ role: 'source', assetId: 'vid11111' }] })
    expect(buildBody({ mode: 'enhance', op: 'upscale', kind: 'video', model: veo, draft: h }, { withSession: false })['inputs']).toEqual({ video: { assetId: 'vid11111' } })
    expect(buildBody({ mode: 'restyle', op: 'restyle', kind: 'video', model: veo, draft: draft({ prompt: 'p', inputs: [{ role: 'video', assetId: 'vid11111' }] }) }, { withSession: false })['inputs']).toEqual({ video: { assetId: 'vid11111' } })
  })
  it('wraps the prompt in the chosen style and maps strength onto a spec range', () => {
    expect(composePrompt({ prompt: 'a fox', params: { style_id: 'flat-vector' } }, 'image')).toMatch(/^a fox, flat vector illustration/)
    expect(composePrompt({ prompt: '', params: { style_id: 'flat-vector' } }, 'restyle')).toMatch(/^the scene, flat vector/)
    const spec = [{ key: 'strength', label: 'Strength', type: 'number' as const, min: 0, max: 1, default: 0.5 }]
    expect(requestParams(spec, { strength: 80 })).toEqual({ strength: 0.8 })
    expect(requestParams(spec, {})).toEqual({ strength: 0.5 })
    expect(requestParams([], { strength: 80, brush_size: 3 })).toEqual({})
  })
  it('prunes params that the new model cannot take but keeps UI-only keys', () => {
    expect(pruneParams({ aspect_ratio: '16:9', n: 2, style_id: 's', brush_size: 9, seed: 5 }, [enumSpec('aspect_ratio', ['1:1']), { key: 'n', label: 'n', type: 'integer', min: 1, max: 4 }]))
      .toEqual({ n: 2, style_id: 's', brush_size: 9 })
  })
  it('multiplies the per-image estimate by the count, not other units', () => {
    expect(estimateTotal(IMAGE_MODELS[1]!, { n: 4 }, 0.0336)).toBe(0.1344)
    expect(estimateTotal(VIDEO_MODELS[0]!, { n: 4 }, 0.9)).toBe(0.9)
    expect(estimateTotal(IMAGE_MODELS[1]!, {}, undefined)).toBeUndefined()
  })
})

describe('model picker data', () => {
  const entries = pickerEntries(candidateModels(IMAGE_MODELS, 'image', ['t2i']), ALL_CONFIGURED)
  it('collapses same-label models into the best provider and notes the others', () => {
    const nano = entries.filter((e) => e.model.label === 'Nano Banana 2.1')
    expect(nano).toHaveLength(1)
    expect(nano[0]!.model.provider).toBe('google')
    expect(nano[0]!.alsoVia).toEqual(['OpenRouter'])
    expect(labelKey('FLUX Fill Pro (inpaint)')).toBe('fluxfillpro')
  })
  it('groups Subscriptions first, then usable providers, then providers that need a key', () => {
    expect(entries.map((e) => e.group)).toEqual(['Subscriptions', 'Google', 'OpenAI', 'Replicate'])
    expect(entries.find((e) => e.model.provider === 'replicate')?.configured).toBe(false)
  })
  it('shows Included for subscriptions and a price for the rest', () => {
    const grok = entries.find((e) => e.model.provider === 'grok-sub')!
    expect(grok.price).toBe('Included')
    expect(grok.description).toBe('On your Grok subscription')
    expect(priceLabel(IMAGE_MODELS[1]!)).toBe('≈ $0.034')
    expect(priceLabel(VIDEO_MODELS[0]!)).toBe('≈ $0.15/s')
    expect(priceLabel(model({ id: 'openai:x', label: 'x' }))).toBeUndefined()
    expect(formatUsd(0.13)).toBe('$0.13')
    expect(formatUsd(0.05)).toBe('$0.05')
  })
  it('badges capabilities', () => {
    expect(badgesFor(IMAGE_MODELS[1]!)).toEqual(['4 images', 'Refs ×14', '4K'])
    expect(badgesFor(VIDEO_MODELS[0]!)).toContain('Start + end frame')
    expect(badgesFor(VIDEO_MODELS[0]!)).toContain('Audio')
    expect(badgesFor(IMAGE_MODELS[4]!)).toEqual(expect.arrayContaining(['quality', 'Inpaint']))
    expect(badgesFor(IMAGE_MODELS[0]!)).toContain('fast')
  })
  it('defaults to the remembered usable model, else the best usable, else the best', () => {
    const c = candidateModels(IMAGE_MODELS, 'image', ['t2i'])
    expect(defaultModel(c, ALL_CONFIGURED)?.provider).toBe('grok-sub')
    expect(defaultModel(c, ALL_CONFIGURED, 'openai:gpt-image')?.id).toBe('openai:gpt-image')
    expect(defaultModel(c, ALL_CONFIGURED, 'replicate:flux-schnell')?.id).not.toBe('replicate:flux-schnell')
    expect(defaultModel(c, { replicate: false })?.provider).toBeDefined()
    expect(defaultModel([], ALL_CONFIGURED)).toBeUndefined()
  })
})

import type { ModelDescriptor, ParamSpec, AssetRecord } from '../../../src/client/workbench/types.js'

export const enumSpec = (key: string, values: string[], def?: string): ParamSpec => ({ key, label: key, type: 'enum', values, ...(def === undefined ? {} : { default: def }) })
export const nSpec = (max = 4): ParamSpec => ({ key: 'n', label: 'Images', type: 'integer', min: 1, max, default: 1 })

export function model(over: Partial<ModelDescriptor> & { id: string; label: string }): ModelDescriptor {
  const [provider, remoteId] = over.id.split(':') as [ModelDescriptor['provider'], string]
  return { provider, remoteId: remoteId ?? over.id, capabilities: ['t2i', 'i2i'], inputs: { images: { max: 4, roles: ['ref', 'source'] } }, params: [], async: 'sync', curated: true, tier: 'value', ...over }
}

export const IMAGE_MODELS: ModelDescriptor[] = [
  model({ id: 'grok-sub:grok-imagine', label: 'Grok Imagine', params: [enumSpec('aspect_ratio', ['1:1', '3:2', '16:9', '9:16'], '1:1'), nSpec(4)], tier: 'draft' }),
  model({ id: 'google:nano-banana-2', label: 'Nano Banana 2.1', params: [enumSpec('aspect_ratio', ['1:1', '3:2', '16:9'], '1:1'), nSpec(4), enumSpec('resolution', ['1K', '2K', '4K'], '1K'), { key: 'seed', label: 'Seed', type: 'integer', min: 0, max: 4294967295 }], inputs: { images: { max: 14, roles: ['ref', 'source'] } }, pricing: { unit: 'image', usd: 0.0336 } }),
  model({ id: 'openrouter:google/nano-banana-2', label: 'Nano Banana 2.1', params: [enumSpec('aspect_ratio', ['1:1'], '1:1')], pricing: { unit: 'image', usd: 0.04 } }),
  model({ id: 'replicate:flux-schnell', label: 'FLUX Schnell', capabilities: ['t2i'], params: [], inputs: {}, pricing: { unit: 'image', usd: 0.003 } }),
  model({ id: 'openai:gpt-image', label: 'GPT Image 2.6', capabilities: ['t2i', 'i2i', 'inpaint'], params: [nSpec(2)], pricing: { unit: 'image', usd: 0.13 }, tier: 'quality' }),
]
export const VIDEO_MODELS: ModelDescriptor[] = [
  model({ id: 'google:veo', label: 'Veo 3.1 Fast', capabilities: ['t2v', 'i2v', 'first-last-frame'], inputs: { images: { max: 3, roles: ['first', 'last', 'ref'] } }, async: 'job',
    params: [{ key: 'duration', label: 'Duration', type: 'integer', min: 3, max: 8, default: 6 }, enumSpec('aspect_ratio', ['16:9', '9:16'], '16:9'), enumSpec('resolution', ['720p', '1080p'], '720p'), { key: 'generate_audio', label: 'Audio', type: 'boolean', default: true }], pricing: { unit: 'second', usd: 0.15 } }),
  model({ id: 'replicate:t2v-only', label: 'T2V Only', capabilities: ['t2v'], inputs: {}, async: 'job', params: [enumSpec('duration', ['3', '5', '8'], '5')], pricing: { unit: 'second', usd: 0.1 } }),
]
export const ALL_CONFIGURED = { 'grok-sub': true, google: true, openrouter: true, replicate: false, openai: true }

export const asset = (id: string, kind: 'image' | 'video' = 'image'): AssetRecord => ({ id, sha256: id, kind, ext: kind === 'image' ? 'png' : 'mp4', mime: kind === 'image' ? 'image/png' : 'video/mp4', bytes: 1, createdAt: 1, source: 'import', favorite: false, tags: [] })

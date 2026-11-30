// Pure model-picker logic: which models serve a request, how they are grouped, de-duplicated, badged and priced.
import type { Capability, MediaKind, ModelDescriptor, ProviderId } from '../workbench/types.js'
import { prt } from './i18n.js'

/** Providers that bill through a plan the user already pays for: no per-run price. */
export const SUBSCRIPTION_PROVIDERS: readonly ProviderId[] = ['grok-sub', 'google-sub']
export const isSubscription = (provider: ProviderId | string): boolean => (SUBSCRIPTION_PROVIDERS as readonly string[]).includes(provider)

export const PROVIDER_NAME: Readonly<Record<string, string>> = {
  openrouter: 'OpenRouter', replicate: 'Replicate', google: 'Google', 'grok-sub': 'Grok', 'google-sub': 'Gemini', comfyui: 'ComfyUI', openai: 'OpenAI', 'openai-compat': 'OpenAI-compatible', xai: 'xAI',
}
export const providerName = (provider: string): string => PROVIDER_NAME[provider] ?? provider

const TIER_RANK = { value: 0, draft: 1, quality: 2 } as const
const VIDEO_CAPS: readonly Capability[] = ['t2v', 'i2v', 'v2v', 'extend', 'upscale-video', 'first-last-frame']
export const modelKindOf = (model: Pick<ModelDescriptor, 'capabilities'>): MediaKind => (model.capabilities.some((c) => VIDEO_CAPS.includes(c)) ? 'video' : 'image')

/** Models of `kind` that have every needed capability (deprecated ones never offered). */
export function candidateModels(models: readonly ModelDescriptor[], kind: MediaKind, needed: readonly Capability[]): ModelDescriptor[] {
  return models.filter((m) => modelKindOf(m) === kind && m.deprecated !== true && needed.every((c) => m.capabilities.includes(c)))
}

/** `≈ $0.034`: three decimals below ten cents (trailing zero trimmed, at least two), cents above. */
export function formatUsd(value: number): string {
  if (value === 0) return '$0'
  if (value >= 10) return `$${value.toFixed(0)}`
  if (value >= 0.1) return `$${value.toFixed(2)}`
  const text = value.toFixed(3)
  return `$${text.endsWith('0') ? text.slice(0, -1) : text}`
}

/** The picker's price badge: "Included" for subscriptions, "≈ $x" (with the unit when it is not per image) from pricing data, else nothing. */
export function priceLabel(model: ModelDescriptor): string | undefined {
  if (isSubscription(model.provider)) return prt('included')
  const p = model.pricing
  if (p === undefined) return undefined
  const unit = p.unit === 'image' ? '' : p.unit === 'second' ? '/s' : p.unit === 'megapixel' ? '/MP' : p.unit === 'megapixel-second' ? '/MP·s' : '/run'
  return `≈ ${formatUsd(p.usd)}${unit}`
}

export function maxImages(model: ModelDescriptor): number | undefined {
  const spec = model.params.find((s) => s.key === 'n')
  return spec !== undefined && (spec.type === 'integer' || spec.type === 'number') ? spec.max : undefined
}

/** Capability badges of a picker row (text only, in the order they are shown). */
export function badgesFor(model: ModelDescriptor): string[] {
  const out: string[] = []
  const kind = modelKindOf(model)
  const n = maxImages(model)
  if (kind === 'image' && n !== undefined && n > 1) out.push(prt('badgeImages', { n }))
  const refs = model.inputs.images
  if (kind === 'image' && refs !== undefined && refs.max > 1 && refs.roles.includes('ref')) out.push(prt('badgeRefs', { n: refs.max }))
  if (model.capabilities.includes('first-last-frame')) out.push(prt('badgeFrames'))
  else if (model.capabilities.includes('i2v')) out.push(prt('badgeStart'))
  if (model.params.some((s) => s.key === 'generate_audio')) out.push(prt('badgeAudio'))
  if (model.tier === 'draft') out.push(prt('badgeFast'))
  if (model.tier === 'quality') out.push(prt('badgeQuality'))
  if (model.params.some((s) => s.type === 'enum' && s.values.some((v) => /^4k$/i.test(v)))) out.push(prt('badge4k'))
  if (model.capabilities.includes('inpaint')) out.push(prt('badgeInpaint'))
  if (model.capabilities.includes('upscale-image') || model.capabilities.includes('upscale-video')) out.push(prt('badgeUpscale'))
  if (model.capabilities.includes('v2v')) out.push(prt('badgeVideoIn'))
  return out
}

/** One-line description built from facts we hold (a note from the price table, else the tier). */
export function describeModel(model: ModelDescriptor): string {
  if (isSubscription(model.provider)) return prt('descSub', { provider: providerName(model.provider) })
  const note = model.pricing?.note
  if (note !== undefined && note.length >= 18) return note.charAt(0).toUpperCase() + note.slice(1)
  return model.tier === 'quality' ? prt('descQuality') : model.tier === 'draft' ? prt('descDraft') : prt('descValue')
}

export const labelKey = (label: string): string => label.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '')

/** Better first: a key we can use, then a subscription, then a curated preset, cheaper tier, then name. */
export function compareModels(a: ModelDescriptor, b: ModelDescriptor, configured: Readonly<Record<string, boolean>>): number {
  return Number(configured[b.provider] ?? false) - Number(configured[a.provider] ?? false)
    || Number(isSubscription(b.provider)) - Number(isSubscription(a.provider))
    || Number(b.curated) - Number(a.curated)
    || TIER_RANK[a.tier ?? 'value'] - TIER_RANK[b.tier ?? 'value']
    || (a.pricing?.usd ?? Infinity) - (b.pricing?.usd ?? Infinity)
    || a.label.localeCompare(b.label)
}

export interface PickerEntry {
  model: ModelDescriptor
  configured: boolean
  group: string
  badges: string[]
  price: string | undefined
  description: string
  /** Providers that offer a same-named model we folded into this row. */
  alsoVia: string[]
}

/**
 * Rows for the picker: same-label models from several providers collapse into the best one (the others are noted in `alsoVia`),
 * then they are grouped Subscriptions → providers you can use → providers that still need a key.
 */
export function pickerEntries(candidates: readonly ModelDescriptor[], configured: Readonly<Record<string, boolean>>): PickerEntry[] {
  const sorted = [...candidates].sort((a, b) => compareModels(a, b, configured))
  const kept = new Map<string, PickerEntry>()
  for (const model of sorted) {
    const key = labelKey(model.label)
    const have = kept.get(key)
    if (have !== undefined) { if (have.model.provider !== model.provider && !have.alsoVia.includes(providerName(model.provider))) have.alsoVia.push(providerName(model.provider)); continue }
    const usable = configured[model.provider] ?? false
    kept.set(key, {
      model, configured: usable, badges: badgesFor(model), price: priceLabel(model), description: describeModel(model), alsoVia: [],
      group: usable && isSubscription(model.provider) ? prt('subscriptions') : providerName(model.provider),
    })
  }
  const rows = [...kept.values()]
  const rank = (e: PickerEntry): number => (e.group === prt('subscriptions') ? 0 : e.configured ? 1 : 2)
  const order = [...new Set(rows.map((e) => e.group))].sort((a, b) => {
    const ra = rank(rows.find((e) => e.group === a)!); const rb = rank(rows.find((e) => e.group === b)!)
    return ra - rb || a.localeCompare(b)
  })
  return rows.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group))
}

/** What to preselect: the remembered model when still offered and usable, else the best usable one, else the best one. */
export function defaultModel(candidates: readonly ModelDescriptor[], configured: Readonly<Record<string, boolean>>, remembered?: string): ModelDescriptor | undefined {
  const sorted = [...candidates].sort((a, b) => compareModels(a, b, configured))
  const usable = sorted.filter((m) => configured[m.provider] ?? false)
  return sorted.find((m) => m.id === remembered && (configured[m.provider] ?? false)) ?? usable[0] ?? sorted[0]
}

/** Two-letter tile text and a stable hue (0-359) for a model's monogram. */
export function monogram(label: string): { text: string; hue: number } {
  const words = label.split(/[^A-Za-z0-9]+/).filter(Boolean)
  const text = (words.length > 1 ? `${words[0]![0]}${words[1]![0]}` : (words[0] ?? '?').slice(0, 2)).toUpperCase()
  let hash = 0
  for (const ch of label) hash = (hash * 31 + ch.charCodeAt(0)) % 360
  return { text, hue: hash }
}

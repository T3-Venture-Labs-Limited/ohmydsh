// Pure formatting for the detail view's info panel and the lineage strip.
import type { AssetEdge, AssetRecord } from '../workbench/types.js'
import { usd } from '../workbench/format.js'
import { dayKey, dayLabel } from './layout.js'
import { gt, type Key } from './i18n.js'

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
const COMMON: readonly [number, number][] = [[1, 1], [4, 5], [5, 4], [3, 2], [2, 3], [4, 3], [3, 4], [16, 9], [9, 16], [21, 9], [9, 21], [3, 1], [1, 3]]

/** "4:5": the reduced ratio, or the nearest common one (within 2%) when the reduction is unwieldy. */
export function aspectLabel(width: number, height: number): string {
  if (width <= 0 || height <= 0) return ''
  const d = gcd(width, height)
  const rw = width / d; const rh = height / d
  if (rw <= 21 && rh <= 21) return `${String(rw)}:${String(rh)}`
  const ar = width / height
  for (const [a, b] of COMMON) if (Math.abs(ar - a / b) / (a / b) < 0.02) return `${String(a)}:${String(b)}`
  return ar >= 1 ? `${ar.toFixed(2)}:1` : `1:${(1 / ar).toFixed(2)}`
}

export function sizeLine(asset: Pick<AssetRecord, 'width' | 'height' | 'kind' | 'durationMs' | 'fps'>): string {
  const parts: string[] = []
  if (asset.width !== undefined && asset.height !== undefined) {
    parts.push(`${String(asset.width)} × ${String(asset.height)}`)
    const ratio = aspectLabel(asset.width, asset.height)
    if (ratio !== '') parts.push(ratio)
  }
  if (asset.kind === 'video' && asset.durationMs !== undefined) {
    const s = Math.round(asset.durationMs / 1000)
    parts.push(`${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`)
    if (asset.fps !== undefined) parts.push(`${String(Math.round(asset.fps))} fps`)
  }
  return parts.join(' · ')
}

const SKIP_PARAMS = new Set(['seed', 'n', 'aspect_ratio', 'negative_prompt'])
/** "2K · thinking: high": the request params the user can reuse, without the ones shown elsewhere. */
export function paramsLine(params: AssetRecord['params']): string {
  if (params === undefined) return ''
  const out: string[] = []
  for (const [key, value] of Object.entries(params)) {
    if (SKIP_PARAMS.has(key) || value === null || value === undefined || typeof value === 'object') continue
    const name = key.replace(/_/g, ' ')
    if (typeof value === 'boolean') out.push(value ? name : `${name}: off`)
    else out.push(/^\d+[kK]$|^\d{3,4}p$/.test(String(value)) ? String(value) : `${name}: ${String(value)}`)
  }
  return out.join(' · ')
}

const isSubscription = (provider: string | undefined): boolean => provider !== undefined && provider.endsWith('-sub')

/** "Today, 14:32 · $0.13" (subscription models show "Included"). */
export function createdLine(asset: Pick<AssetRecord, 'createdAt' | 'costUsd' | 'provider'>, now: number = Date.now()): string {
  const date = new Date(asset.createdAt)
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  const day = dayLabel(dayKey(asset.createdAt), now, { today: gt('today'), yesterday: gt('yesterday') })
  const cost = isSubscription(asset.provider) ? gt('included') : asset.costUsd !== undefined && asset.costUsd > 0 ? usd(asset.costUsd) : undefined
  return `${day}, ${time}${cost === undefined ? '' : ` · ${cost}`}`
}

const PROVIDERS: Record<string, string> = { openrouter: 'OpenRouter', replicate: 'Replicate', google: 'Google', 'google-sub': 'Google', 'grok-sub': 'Grok', xai: 'xAI', openai: 'OpenAI', 'openai-compat': 'OpenAI-compatible', comfyui: 'ComfyUI' }
export const providerName = (provider: string | undefined): string | undefined => (provider === undefined ? undefined : (PROVIDERS[provider] ?? provider))

/** Two-letter monogram of a model label ("Nano Banana Pro" → "NP"). */
export function monogram(label: string): string {
  const words = label.split(/[\s\-_./:]+/).filter((w) => w !== '')
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase()
  return (words[0]![0]! + words[words.length > 2 ? 2 : 1]![0]!).toUpperCase()
}

/* ---------------------------------- lineage ---------------------------------- */

export interface LineageItem { id: string; label: string; current?: boolean }
export interface LineageStrip { parents: LineageItem[]; current: LineageItem; children: LineageItem[] }

const ROLE_KEY: Record<AssetEdge['role'], Key> = {
  source: 'roleSource', reference: 'roleReference', mask: 'roleMask', first_frame: 'roleFirstFrame', last_frame: 'roleLastFrame', video: 'roleVideo', 'upscale-of': 'roleUpscaleOf', 'extend-of': 'roleExtendOf',
}
const OP_KEY: Record<string, Key> = { generate: 'opGenerate', edit: 'opEdit', inpaint: 'opInpaint', upscale: 'opUpscale', animate: 'opAnimate', restyle: 'opRestyle', extend: 'opExtend' }

/** The asset's direct parents ("Reference", "Source"…) and children ("Upscale", "Edit"…) from the lineage route, for the strip under the prompt. */
export function buildLineage(currentId: string, kind: AssetRecord['kind'], nodes: readonly AssetRecord[], edges: readonly AssetEdge[]): LineageStrip {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const parents = edges.filter((e) => e.childId === currentId && e.parentId !== currentId).sort((a, b) => a.ord - b.ord).map((e) => ({ id: e.parentId, label: gt(ROLE_KEY[e.role]) }))
  const children = edges.filter((e) => e.parentId === currentId && e.childId !== currentId).map((e) => {
    const child = byId.get(e.childId)
    const op = child?.op === undefined ? undefined : OP_KEY[child.op]
    const scale = child?.op === 'upscale' && child.params !== undefined && child.params['scale'] !== undefined ? ` ${String(child.params['scale'])}×` : ''
    return { id: e.childId, label: `${op === undefined ? gt(ROLE_KEY[e.role]) : gt(op)}${scale}` }
  })
  const seen = new Set<string>()
  const uniq = (list: LineageItem[]): LineageItem[] => list.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)))
  return { parents: uniq(parents), current: { id: currentId, label: kind === 'video' ? gt('thisVideo') : gt('thisImage'), current: true }, children: uniq(children) }
}

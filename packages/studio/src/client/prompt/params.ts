// Pure helpers over a model's ParamSpec list: which specs get their own chip, the rest go to the Params popover.
import type { ParamSpec, ParamValue } from '../workbench/types.js'
import type { MakeMode } from '../page/studio-store.js'

/**
 * Keys the prompt box keeps in `draft.params` that are NOT model parameters: they are never sent to the host (the host rejects unknown
 * params). Other teams read them from `getState().drafts[mode].params`:
 *   edit_mode   'edit' | 'inpaint' | 'expand'   the Edit segmented control (also reflected in `draft.op`: edit → 'edit', else 'inpaint')
 *   brush_size  number, px (4-200, default 24)  Edit → Inpaint/Expand brush; the mask editor reads and writes it
 *   strength    number, percent (0-100, 80)     Edit → Inpaint/Expand blend of the repainted area (UI-only unless the model has a `strength` spec)
 *   style_id    string                           style-library entry wrapped around the prompt on submit
 *   negative_prompt  string                      moved to the request's `negativePrompt`
 */
export const UI = { editMode: 'edit_mode', brush: 'brush_size', strength: 'strength', styleId: 'style_id', negative: 'negative_prompt' } as const
export const UI_KEYS: readonly string[] = [UI.editMode, UI.brush, UI.strength, UI.styleId, UI.negative]
export const BRUSH = { min: 4, max: 200, default: 24 } as const
export const STRENGTH = { min: 0, max: 100, default: 80 } as const

export type EditMode = 'edit' | 'inpaint' | 'expand'
export const EDIT_MODES: readonly EditMode[] = ['edit', 'inpaint', 'expand']
export const isEditMode = (v: unknown): v is EditMode => typeof v === 'string' && (EDIT_MODES as readonly string[]).includes(v)

export const specOf = (specs: readonly ParamSpec[], key: string): ParamSpec | undefined => specs.find((s) => s.key === key)

/** The value in effect: the user's choice, else the spec's default. */
export function effective(specs: readonly ParamSpec[], params: Readonly<Record<string, ParamValue>>, key: string): ParamValue | undefined {
  const given = params[key]
  if (given !== undefined) return given
  const spec = specOf(specs, key)
  return spec !== undefined && 'default' in spec ? spec.default : undefined
}

/** Keys that get a dedicated chip in a mode (the rest land in the Params popover). */
export function promotedKeys(mode: MakeMode): readonly string[] {
  switch (mode) {
    case 'image': return ['aspect_ratio', 'n']
    case 'video': return ['duration', 'aspect_ratio', 'resolution', 'generate_audio']
    case 'edit': return ['strength']
    case 'enhance': return [...SCALE_KEYS, 'target_resolution', 'creativity']
    case 'restyle': return ['strength', 'keep_motion', 'resolution']
  }
}

/** Specs for the Params popover: everything without its own chip. */
export const remainingSpecs = (specs: readonly ParamSpec[], promoted: readonly string[]): ParamSpec[] => specs.filter((s) => !promoted.includes(s.key))

/** Selectable aspect ratios (an enum spec), or undefined when the model has none. */
export function aspectValues(specs: readonly ParamSpec[]): readonly string[] | undefined {
  const spec = specOf(specs, 'aspect_ratio')
  return spec !== undefined && spec.type === 'enum' ? spec.values : undefined
}

/** `"16:9"` → [16, 9]; anything else (auto, match_input_image) → undefined. */
export function ratioParts(value: string): [number, number] | undefined {
  const m = /^(\d+(?:\.\d+)?)\s*[:/xX]\s*(\d+(?:\.\d+)?)$/.exec(value.trim())
  if (m === null) return undefined
  const w = Number(m[1]); const h = Number(m[2])
  return w > 0 && h > 0 ? [w, h] : undefined
}

/** Box size in px for a ratio so its longer side is `long` (the shape drawn on a ratio button). */
export function ratioBox(value: string, long: number): { w: number; h: number } {
  const parts = ratioParts(value)
  if (parts === undefined) return { w: long, h: long }
  const [w, h] = parts
  return w >= h ? { w: long, h: Math.max(4, Math.round((long * h) / w)) } : { w: Math.max(4, Math.round((long * w) / h)), h: long }
}

export interface CountRange { min: number; max: number }
/** How many images one run can make, capped at 4 (the stage shows up to 2×2). */
export function countRange(specs: readonly ParamSpec[]): CountRange | undefined {
  const spec = specOf(specs, 'n')
  if (spec === undefined || (spec.type !== 'integer' && spec.type !== 'number')) return undefined
  const max = Math.min(4, Math.floor(spec.max))
  return max > Math.max(1, spec.min) ? { min: Math.max(1, Math.ceil(spec.min)), max } : undefined
}

export interface DurationSteps { steps: number[]; asString: boolean }
/** Allowed durations for the Stepper: an integer range or an enum of numbers (sent back as strings for enums). */
export function durationSteps(specs: readonly ParamSpec[]): DurationSteps | undefined {
  const spec = specOf(specs, 'duration')
  if (spec === undefined) return undefined
  if (spec.type === 'enum') {
    const steps = spec.values.map(Number).filter((n) => Number.isFinite(n)).sort((a, b) => a - b)
    return steps.length > 1 ? { steps, asString: true } : undefined
  }
  if (spec.type === 'integer' || spec.type === 'number') {
    const steps: number[] = []
    for (let v = Math.ceil(spec.min); v <= spec.max && steps.length < 120; v += 1) steps.push(v)
    return steps.length > 1 ? { steps, asString: false } : undefined
  }
  return undefined
}

/** Scale choices for Enhance (2×/4×): from an enum like ['2x','4x','6x'] / ['2','4'] or a numeric range, under whichever key the model uses. */
export interface ScaleOption { value: ParamValue; label: string }
export const SCALE_KEYS: readonly string[] = ['upscale_factor', 'desired_increase']
export function scaleOptions(specs: readonly ParamSpec[]): { key: string; options: ScaleOption[] } | undefined {
  const spec = specs.find((s) => SCALE_KEYS.includes(s.key))
  if (spec === undefined) return undefined
  if (spec.type === 'enum') return { key: spec.key, options: spec.values.map((v) => ({ value: v, label: `${v.replace(/x$/i, '')}×` })) }
  if (spec.type === 'number' || spec.type === 'integer') {
    const wanted = [2, 4, 6, 8].filter((n) => n >= spec.min && n <= spec.max)
    return wanted.length > 0 ? { key: spec.key, options: wanted.map((n) => ({ value: n, label: `${n}×` })) } : undefined
  }
  return undefined
}

export const clampNumber = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n))

// ParamSpec helpers: which params show for the chosen model and how values carry over when the model changes.
import type { ParamSpec, ParamValue } from './types.js'

export type ParamValues = Record<string, ParamValue>

export function defaultsFor(specs: readonly ParamSpec[]): ParamValues {
  const out: ParamValues = {}
  for (const spec of specs) if ('default' in spec && spec.default !== undefined) out[spec.key] = spec.default
  return out
}

/** A param is visible when its `when` gate matches the effective (chosen or default) value of the gating param. */
export function isVisible(spec: ParamSpec, values: ParamValues, specs: readonly ParamSpec[]): boolean {
  if (spec.when === undefined) return true
  const gate = values[spec.when.key] ?? (specs.find(s => s.key === spec.when!.key) as { default?: ParamValue } | undefined)?.default
  return gate !== undefined && spec.when.in.includes(gate)
}

/** Keep only params that exist on the model and are visible; used when switching models. */
export function carryOver(previous: ParamValues, specs: readonly ParamSpec[]): ParamValues {
  const next = defaultsFor(specs)
  for (const spec of specs) {
    const value = previous[spec.key]
    if (value === undefined) continue
    if (spec.type === 'enum' && typeof value === 'string' && spec.values.includes(value)) next[spec.key] = value
    else if ((spec.type === 'number' || spec.type === 'integer') && typeof value === 'number' && value >= spec.min && value <= spec.max) next[spec.key] = value
    else if (spec.type === 'boolean' && typeof value === 'boolean') next[spec.key] = value
    else if (spec.type === 'text' && typeof value === 'string') next[spec.key] = value
  }
  return next
}

export function visibleValues(values: ParamValues, specs: readonly ParamSpec[]): ParamValues {
  const out: ParamValues = {}
  for (const spec of specs) { if (isVisible(spec, values, specs) && values[spec.key] !== undefined) out[spec.key] = values[spec.key]! }
  return out
}

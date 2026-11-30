// Pure prompt-box logic: what a mode runs (op + media kind), which input slots it has, whether it may be sent, and the request body.
import type { InputRole, MakeMode, ModeDraft, Scope } from '../page/studio-store.js'
import { carryOver, visibleValues } from '../workbench/params-form.js'
import { STYLES, type StylePrompt } from '../workbench/styles-data.js'
import type { AssetRecord, Capability, MediaKind, ModelDescriptor, Operation, ParamSpec, ParamValue } from '../workbench/types.js'
import { prt, type Key } from './i18n.js'
import { EDIT_MODES, isEditMode, specOf, STRENGTH, UI, UI_KEYS, type EditMode } from './params.js'

export const PLACEHOLDER: Readonly<Record<MakeMode, Key>> = { image: 'phImage', video: 'phVideo', edit: 'phEdit', enhance: 'phEnhance', restyle: 'phRestyle' }

export type AssetLookup = (id: string) => AssetRecord | undefined

export const idsOf = (draft: Pick<ModeDraft, 'inputs'>, ...roles: InputRole[]): string[] => draft.inputs.filter((i) => roles.includes(i.role)).map((i) => i.assetId)

export function editModeOf(draft: Pick<ModeDraft, 'op' | 'params'>): EditMode {
  const given = draft.params[UI.editMode]
  if (isEditMode(given)) return given
  return draft.op === 'inpaint' ? 'inpaint' : 'edit'
}

export interface ResolvedMode { op: Operation; kind: MediaKind }

/** What the mode runs now. Derived from the inputs, so a stale `draft.op` (set by a "send to" before inputs changed) never decides. */
export function resolveMode(mode: MakeMode, draft: ModeDraft, lookup: AssetLookup): ResolvedMode {
  switch (mode) {
    case 'image': return { op: 'generate', kind: 'image' }
    case 'video': {
      if (idsOf(draft, 'video').length > 0) return { op: 'extend', kind: 'video' }
      return { op: idsOf(draft, 'startFrame').length > 0 ? 'animate' : 'generate', kind: 'video' }
    }
    case 'edit': return { op: editModeOf(draft) === 'edit' ? 'edit' : 'inpaint', kind: 'image' }
    case 'enhance': {
      const first = draft.inputs.find((i) => i.role === 'source' || i.role === 'video')
      const asset = first === undefined ? undefined : lookup(first.assetId)
      return { op: 'upscale', kind: first?.role === 'video' || asset?.kind === 'video' ? 'video' : 'image' }
    }
    case 'restyle': return { op: 'restyle', kind: 'video' }
  }
}

export function neededCapabilities(kind: MediaKind, op: Operation, has: { refs: boolean; start: boolean; end: boolean }): Capability[] {
  if (kind === 'video') {
    switch (op) {
      case 'generate': return has.start && has.end ? ['first-last-frame'] : has.start ? ['i2v'] : ['t2v']
      case 'animate': return has.end ? ['first-last-frame'] : ['i2v']
      case 'restyle': return ['v2v']
      case 'extend': return ['extend']
      default: return ['upscale-video']
    }
  }
  switch (op) {
    case 'generate': return has.refs ? ['i2i'] : ['t2i']
    case 'inpaint': return ['inpaint']
    case 'upscale': return ['upscale-image']
    default: return ['i2i']
  }
}

/* ------------------------------------ input slots ------------------------------------ */

export interface SlotSpec {
  id: string
  /** Role a new asset lands in (Enhance puts a video in `video` instead). */
  role: InputRole
  /** Roles whose inputs fill this slot. */
  roles: readonly InputRole[]
  label: Key
  accepts: 'image' | 'video' | 'media'
  multiple: boolean
  max: number
  required: boolean
  /** Drawn even when empty (a drop target); otherwise only once it holds something. */
  showEmpty: boolean
  /** Why it cannot take an asset right now. */
  disabled?: Key
}

const roleCap = (model: ModelDescriptor | undefined): number => model?.inputs.images?.max ?? 0
const takesRef = (model: ModelDescriptor | undefined): boolean => model !== undefined && (model.inputs.images?.roles.includes('ref') ?? false) && roleCap(model) > 0

export function slotsFor(mode: MakeMode, op: Operation, model: ModelDescriptor | undefined, draft: ModeDraft): SlotSpec[] {
  const has = (role: InputRole): boolean => idsOf(draft, role).length > 0
  const caps = model?.capabilities ?? []
  switch (mode) {
    case 'image': {
      const supported = model === undefined || (caps.includes('i2i') && roleCap(model) > 0)
      return [{ id: 'reference', role: 'reference', roles: ['reference'], label: 'slotReference', accepts: 'image', multiple: true, max: Math.max(1, roleCap(model) || 8), required: false, showEmpty: false, ...(supported ? {} : { disabled: 'noRefs' as const }) }]
    }
    case 'video': {
      if (op === 'extend') return [{ id: 'video', role: 'video', roles: ['video'], label: 'slotSourceVideo', accepts: 'video', multiple: false, max: 1, required: true, showEmpty: true }]
      const out: SlotSpec[] = []
      const frames = model === undefined || caps.includes('i2v') || caps.includes('first-last-frame')
      if (frames || has('startFrame')) out.push({ id: 'start', role: 'startFrame', roles: ['startFrame'], label: 'slotStart', accepts: 'image', multiple: false, max: 1, required: false, showEmpty: true })
      if (caps.includes('first-last-frame') || has('endFrame')) out.push({ id: 'end', role: 'endFrame', roles: ['endFrame'], label: 'slotEnd', accepts: 'image', multiple: false, max: 1, required: false, showEmpty: true, ...(has('startFrame') ? {} : { disabled: 'endNeedsStart' as const }) })
      if (takesRef(model) || has('reference')) out.push({ id: 'reference', role: 'reference', roles: ['reference'], label: 'slotReference', accepts: 'image', multiple: true, max: Math.max(1, roleCap(model) - 2), required: false, showEmpty: true })
      return out
    }
    case 'edit': {
      const out: SlotSpec[] = [{ id: 'source', role: 'source', roles: ['source'], label: 'slotSourceImage', accepts: 'image', multiple: false, max: 1, required: true, showEmpty: true }]
      if (op === 'edit' && ((model?.inputs.images?.max ?? 0) > 1 || has('reference'))) out.push({ id: 'reference', role: 'reference', roles: ['reference'], label: 'slotReference', accepts: 'image', multiple: true, max: Math.max(1, roleCap(model) - 1), required: false, showEmpty: false })
      if (op === 'inpaint' || has('mask')) out.push({ id: 'mask', role: 'mask', roles: ['mask'], label: 'slotMask', accepts: 'image', multiple: false, max: 1, required: false, showEmpty: false })
      return out
    }
    case 'enhance': return [{ id: 'source', role: 'source', roles: ['source', 'video'], label: 'slotSource', accepts: 'media', multiple: false, max: 1, required: true, showEmpty: true }]
    case 'restyle': {
      const out: SlotSpec[] = [{ id: 'video', role: 'video', roles: ['video'], label: 'slotSourceVideo', accepts: 'video', multiple: false, max: 1, required: true, showEmpty: true }]
      if (takesRef(model) || has('reference')) out.push({ id: 'reference', role: 'reference', roles: ['reference'], label: 'slotReference', accepts: 'image', multiple: false, max: 1, required: false, showEmpty: false })
      return out
    }
  }
}

export const slotAssetIds = (slot: SlotSpec, draft: ModeDraft): string[] => idsOf(draft, ...slot.roles)

/** The role an asset takes in a slot: Enhance keeps a video in `video`. */
export const roleFor = (slot: SlotSpec, asset: Pick<AssetRecord, 'kind'>): InputRole => (slot.id === 'source' && slot.accepts === 'media' && asset.kind === 'video' ? 'video' : slot.role)
export const accepts = (slot: SlotSpec, asset: Pick<AssetRecord, 'kind'>): boolean => slot.accepts === 'media' || slot.accepts === asset.kind

/** The draft inputs after putting `assets` into a slot (single slots are replaced, multi slots append up to `max`). */
export function withSlotAssets(draft: ModeDraft, slot: SlotSpec, assets: readonly AssetRecord[]): ModeDraft['inputs'] {
  const ok = assets.filter((a) => accepts(slot, a))
  if (ok.length === 0) return draft.inputs
  if (!slot.multiple) {
    const first = ok[0]!
    return [...draft.inputs.filter((i) => !slot.roles.includes(i.role)), { role: roleFor(slot, first), assetId: first.id }]
  }
  const have = new Set(idsOf(draft, ...slot.roles))
  const room = Math.max(0, slot.max - have.size)
  const added = ok.filter((a) => !have.has(a.id)).slice(0, room)
  return [...draft.inputs, ...added.map((a) => ({ role: roleFor(slot, a), assetId: a.id }))]
}

/** Drop one asset (or the whole slot); removing the start frame also clears the end frame it enabled. */
export function withoutAsset(draft: ModeDraft, slot: SlotSpec, assetId?: string): ModeDraft['inputs'] {
  let inputs = draft.inputs.filter((i) => !(slot.roles.includes(i.role) && (assetId === undefined || i.assetId === assetId)))
  if (slot.id === 'start' && !inputs.some((i) => i.role === 'startFrame')) inputs = inputs.filter((i) => i.role !== 'endFrame')
  return inputs
}

/** Where a loose file or dropped asset goes: the first slot that takes it and has room. */
export function firstOpenSlot(slots: readonly SlotSpec[], draft: ModeDraft, asset: Pick<AssetRecord, 'kind'>): SlotSpec | undefined {
  return slots.find((s) => s.disabled === undefined && accepts(s, asset) && s.id !== 'mask' && slotAssetIds(s, draft).length < s.max)
}

/* ------------------------------------ validity ------------------------------------ */

export type Blocker =
  | { kind: 'model' } | { kind: 'key'; provider: string } | { kind: 'input'; slot: Key } | { kind: 'mask' } | { kind: 'prompt' }

export function blockerFor(a: { op: Operation; model: ModelDescriptor | undefined; configured: Readonly<Record<string, boolean>>; slots: readonly SlotSpec[]; draft: ModeDraft; prompt: string }): Blocker | undefined {
  if (a.model === undefined) return { kind: 'model' }
  if (a.configured[a.model.provider] === false) return { kind: 'key', provider: a.model.provider }
  for (const slot of a.slots) if (slot.required && slotAssetIds(slot, a.draft).length === 0) return { kind: 'input', slot: slot.label }
  if (a.op === 'inpaint' && idsOf(a.draft, 'mask').length === 0) return { kind: 'mask' }
  if (a.op !== 'upscale' && a.prompt.trim() === '') return { kind: 'prompt' }
  return undefined
}

export function blockerText(b: Blocker): string {
  switch (b.kind) {
    case 'model': return prt('needModel')
    case 'key': return prt('needKey', { provider: b.provider })
    case 'input': return prt('needInput', { slot: prt(b.slot).toLowerCase() })
    case 'mask': return prt('needMask')
    case 'prompt': return prt('needPrompt')
  }
}

/* ------------------------------------ request ------------------------------------ */

export const styleOf = (draft: Pick<ModeDraft, 'params'>): StylePrompt | undefined => {
  const id = draft.params[UI.styleId]
  return typeof id === 'string' ? STYLES.find((s) => s.id === id) : undefined
}

/** The prompt that is sent: the user's words, wrapped in the chosen style (its `{subject}` slot). */
export function composePrompt(draft: Pick<ModeDraft, 'prompt' | 'params'>, mode: MakeMode): string {
  const text = draft.prompt.trim()
  const style = styleOf(draft)
  if (style === undefined) return text
  const subject = text === '' ? (mode === 'restyle' ? 'the scene' : '') : text
  return style.prompt.replace('{subject}', subject).replace(/^\s*,\s*/, '').trim()
}

export const strengthPercent = (specs: readonly ParamSpec[], params: Readonly<Record<string, ParamValue>>): number => {
  const given = params[UI.strength]
  if (typeof given === 'number') return given
  const spec = specOf(specs, 'strength')
  if (spec !== undefined && (spec.type === 'number' || spec.type === 'integer') && spec.default !== undefined && spec.max > spec.min) return Math.round(((spec.default - spec.min) / (spec.max - spec.min)) * 100)
  return STRENGTH.default
}

/** Params the host accepts for this model: its own specs only (defaults filled, hidden ones dropped), plus a `strength` mapped onto the spec's range. */
export function requestParams(specs: readonly ParamSpec[], draftParams: Readonly<Record<string, ParamValue>>): Record<string, ParamValue> {
  const known: Record<string, ParamValue> = {}
  for (const [k, v] of Object.entries(draftParams)) if (k !== UI.strength) known[k] = v
  const out = visibleValues(carryOver(known, specs), specs)
  const spec = specOf(specs, 'strength')
  const given = draftParams[UI.strength]
  if (spec !== undefined && (spec.type === 'number' || spec.type === 'integer') && typeof given === 'number') {
    const raw = spec.min + ((spec.max - spec.min) * given) / 100
    out['strength'] = spec.type === 'integer' ? Math.round(raw) : Math.round(raw * 1000) / 1000
  }
  return out
}

export interface BodyArgs { mode: MakeMode; op: Operation; kind: MediaKind; model: ModelDescriptor; draft: ModeDraft; scope?: Scope }

/** The POST /jobs (and /estimate) body for the current draft, or the inputs the op needs. `sessionId` only for a known scope. */
export function buildBody(a: BodyArgs, options: { withSession: boolean }): Record<string, unknown> {
  const { op, kind, draft } = a
  const inputs: Record<string, unknown> = {}
  const one = (...roles: InputRole[]): { assetId: string } | undefined => { const id = idsOf(draft, ...roles)[0]; return id === undefined ? undefined : { assetId: id } }
  const set = (key: string, value: unknown): void => { if (value !== undefined) inputs[key] = value }
  const refs = idsOf(draft, 'reference').map((assetId) => ({ assetId }))
  switch (a.mode) {
    case 'image': if (refs.length > 0) set('references', refs); break
    case 'video':
      if (op === 'extend') set('video', one('video'))
      else { set('firstFrame', one('startFrame')); if (idsOf(draft, 'startFrame').length > 0) set('lastFrame', one('endFrame')); if (refs.length > 0) set('references', refs) }
      break
    case 'edit': set('source', one('source')); if (op === 'inpaint') set('mask', one('mask')); if (refs.length > 0) set('references', refs); break
    case 'enhance': if (kind === 'video') set('video', one('video', 'source')); else set('source', one('source')); break
    case 'restyle': set('video', one('video')); if (refs.length > 0) set('references', refs.slice(0, 1)); break
  }
  const negative = typeof draft.params[UI.negative] === 'string' ? (draft.params[UI.negative] as string).trim() : ''
  const prompt = composePrompt(draft, a.mode)
  return {
    op, modelId: a.model.id,
    ...(prompt === '' ? {} : { prompt }),
    ...(negative === '' ? {} : { negativePrompt: negative }),
    inputs, params: requestParams(a.model.params, draft.params),
    ...(options.withSession && a.scope !== undefined && a.scope.source !== 'none' && a.scope.sessionId !== undefined ? { sessionId: a.scope.sessionId } : {}),
  }
}

/** Estimated total: the host prices one image, the box multiplies by the count. */
export function estimateTotal(model: ModelDescriptor | undefined, params: Readonly<Record<string, ParamValue>>, perRun: number | undefined): number | undefined {
  if (perRun === undefined) return undefined
  const n = params['n']
  return model?.pricing?.unit === 'image' && typeof n === 'number' && n > 1 ? Math.round(perRun * n * 10_000) / 10_000 : perRun
}

export { EDIT_MODES }

/** Keep UI-only keys and the model params that are still valid for `specs`; drop the rest (used when the model changes). */
export function pruneParams(previous: Readonly<Record<string, ParamValue>>, specs: readonly ParamSpec[]): Record<string, ParamValue> {
  const valid = carryOver({ ...previous }, specs)
  const out: Record<string, ParamValue> = {}
  for (const [key, value] of Object.entries(previous)) {
    if (UI_KEY_SET.has(key)) out[key] = value
    else if (valid[key] === value) out[key] = value
  }
  return out
}
const UI_KEY_SET: ReadonlySet<string> = new Set(UI_KEYS)

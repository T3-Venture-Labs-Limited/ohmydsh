// The capability-gated chips of a mode. Everything shown is derived from the chosen model's ParamSpecs (params.ts) and the mode's op.
import type { ModeDraft, MakeMode } from '../page/studio-store.js'
import type { ModelDescriptor, Operation, ParamValue } from '../workbench/types.js'
import type { StylePrompt } from '../workbench/styles-data.js'
import { AspectChip, AudioChip, CountChip, CreativityIcon, DurationChip, EditSegment, EnumChip, KeepMotionChip, ParamsChip, ReferenceChip, ScaleSegment, Sep, SliderChip, StyleChip } from './chips.js'
import { prt } from './i18n.js'
import { IconEdit, IconGauge } from './icons.js'
import { editModeOf, strengthPercent } from './logic.js'
import { ModelPicker } from './ModelPicker.js'
import type { PickerEntry } from './models.js'
import { aspectValues, BRUSH, countRange, durationSteps, effective, promotedKeys, remainingSpecs, scaleOptions, specOf, STRENGTH, UI, type EditMode } from './params.js'

export interface ChipRowProps {
  mode: MakeMode
  op: Operation
  model: ModelDescriptor | undefined
  draft: ModeDraft
  entries: readonly PickerEntry[]
  /** Reference slot state for the image mode's Reference chip. */
  reference?: { count: number; disabledReason: string | undefined } | undefined
  onPickModel: (model: ModelDescriptor) => void
  onParam: (key: string, value: ParamValue | undefined) => void
  onEditMode: (mode: EditMode) => void
  onStyle: (style: StylePrompt | undefined) => void
  onOpenReference: (anchor: HTMLElement) => void
}

export function ChipRow(p: ChipRowProps) {
  const { mode, model, draft } = p
  const specs = model?.params ?? []
  const params = draft.params
  const val = (key: string): ParamValue | undefined => effective(specs, params, key)
  const aspects = aspectValues(specs)
  const count = countRange(specs)
  const duration = durationSteps(specs)
  const scales = scaleOptions(specs)
  const resolution = specOf(specs, 'resolution')
  const target = specOf(specs, 'target_resolution')
  const audio = specOf(specs, 'generate_audio')
  const creativity = specOf(specs, 'creativity')
  const strengthSpec = specOf(specs, 'strength')
  const keepMotion = specOf(specs, 'keep_motion')
  const editMode = editModeOf(draft)
  const masked = mode === 'edit' && editMode !== 'edit'
  const showStrength = masked || (strengthSpec !== undefined && (mode === 'edit' || mode === 'restyle'))
  const rest = remainingSpecs(specs, promotedKeys(mode))
  const negative = { enabled: mode !== 'enhance', value: typeof params[UI.negative] === 'string' ? (params[UI.negative] as string) : '' }
  const picker = <ModelPicker entries={p.entries} current={model} onPick={p.onPickModel} />

  const aspect = aspects === undefined ? null : <AspectChip values={aspects} value={typeof val('aspect_ratio') === 'string' ? (val('aspect_ratio') as string) : undefined} onChange={(v) => { p.onParam('aspect_ratio', v) }} />
  const resolutionChip = resolution?.type === 'enum' ? <EnumChip label={prt('resolution')} values={resolution.values} value={typeof val('resolution') === 'string' ? (val('resolution') as string) : undefined} onChange={(v) => { p.onParam('resolution', v) }} /> : null
  const strengthChip = !showStrength ? null : (
    <SliderChip label={prt('strength')} icon={<IconGauge size={16} />} value={strengthPercent(specs, params)} min={STRENGTH.min} max={STRENGTH.max} step={1} format={(v) => `${v}%`} onChange={(v) => { p.onParam(UI.strength, v) }} />
  )
  const settings = <ParamsChip specs={rest} params={params} negative={negative} onParam={p.onParam} onNegative={(v) => { p.onParam(UI.negative, v === '' ? undefined : v) }} />

  switch (mode) {
    case 'image': return (
      <>
        {picker}{aspect}
        {count !== undefined && <CountChip range={count} value={typeof val('n') === 'number' ? (val('n') as number) : count.min} onChange={(n) => { p.onParam('n', n) }} />}
        <StyleChip styleId={typeof params[UI.styleId] === 'string' ? (params[UI.styleId] as string) : undefined} onChange={p.onStyle} />
        {p.reference !== undefined && <ReferenceChip count={p.reference.count} disabledReason={p.reference.disabledReason} onOpen={p.onOpenReference} />}
        {settings}
      </>
    )
    case 'video': return (
      <>
        {picker}
        {(duration !== undefined || aspect !== null || resolutionChip !== null || audio !== undefined) && <Sep />}
        {duration !== undefined && <DurationChip steps={duration} value={typeof val('duration') === 'number' ? (val('duration') as number) : Number(val('duration') ?? duration.steps[0])} onChange={(n) => { p.onParam('duration', duration.asString ? String(n) : n) }} />}
        {aspect}{resolutionChip}
        {audio?.type === 'boolean' && <AudioChip checked={typeof val('generate_audio') === 'boolean' ? (val('generate_audio') as boolean) : audio.default === true} onChange={(v) => { p.onParam('generate_audio', v) }} />}
        {settings}
      </>
    )
    case 'edit': return (
      <>
        <EditSegment value={editMode} onChange={p.onEditMode} />
        {picker}
        {(masked || strengthChip !== null) && <Sep />}
        {masked && (
          <SliderChip label={prt('brush')} icon={<IconEdit size={16} />} value={typeof params[UI.brush] === 'number' ? (params[UI.brush] as number) : BRUSH.default} min={BRUSH.min} max={BRUSH.max} step={1} format={(v) => prt('pxUnit', { n: v })} onChange={(v) => { p.onParam(UI.brush, v) }} />
        )}
        {strengthChip}
        {settings}
      </>
    )
    case 'enhance': return (
      <>
        {picker}
        {(scales !== undefined || target !== undefined || creativity !== undefined) && <Sep />}
        {scales !== undefined && <ScaleSegment options={scales} value={val('upscale_factor')} onChange={(v) => { p.onParam('upscale_factor', v) }} />}
        {target?.type === 'enum' && <EnumChip label={prt('target')} values={target.values} value={typeof val('target_resolution') === 'string' ? (val('target_resolution') as string) : undefined} onChange={(v) => { p.onParam('target_resolution', v) }} />}
        {creativity !== undefined && (creativity.type === 'number' || creativity.type === 'integer') && (
          <SliderChip label={prt('creativity')} icon={<CreativityIcon />} value={typeof val('creativity') === 'number' ? (val('creativity') as number) : creativity.min} min={creativity.min} max={creativity.max} step={creativity.type === 'integer' ? 1 : (creativity.type === 'number' ? creativity.step ?? 0.05 : 1)}
            format={(v) => (creativity.max <= 1 ? `${Math.round(v * 100)}%` : String(Math.round(v * 100) / 100))} onChange={(v) => { p.onParam('creativity', v) }} />
        )}
        {settings}
      </>
    )
    case 'restyle': return (
      <>
        {picker}
        <StyleChip styleId={typeof params[UI.styleId] === 'string' ? (params[UI.styleId] as string) : undefined} onChange={p.onStyle} />
        {strengthChip}
        {keepMotion?.type === 'boolean' && <KeepMotionChip checked={typeof val('keep_motion') === 'boolean' ? (val('keep_motion') as boolean) : keepMotion.default === true} onChange={(v) => { p.onParam('keep_motion', v) }} />}
        {resolutionChip}
        {settings}
      </>
    )
  }
}

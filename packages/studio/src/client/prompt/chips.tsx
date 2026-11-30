// The mode chips of the prompt box. Each one is small and controlled: the owner (ChipRow) passes the value and a change handler.
import { useRef, useState, type ReactNode } from 'react'
import { Chip, ChipSelect, Combobox, Menu, Popover, SegmentedControl, Slider, Stepper, Switch, type ChipSelectOption, type ComboboxOption } from '../../kit/index.js'
import { STYLES, type StylePrompt } from '../workbench/styles-data.js'
import type { ParamSpec, ParamValue } from '../workbench/types.js'
import { gridKeyDown } from './grid-nav.js'
import { prt } from './i18n.js'
import { IconAspect, IconAudio, IconCheck, IconGauge, IconImagePlus, IconMove, IconSettings, IconStyle, IconTimer } from './icons.js'
import { isVisible } from '../workbench/params-form.js'
import { ratioBox, type CountRange, type DurationSteps, type EditMode, type ScaleOption } from './params.js'

/** A chip that opens a card of controls (role dialog) above it. */
export function PopChip({ label, icon, chevron = true, children, content, width, iconOnly = false, selected = false, side = 'top' }: {
  label: string; icon?: ReactNode; chevron?: boolean; children?: ReactNode; content: (close: () => void) => ReactNode; width?: number | string; iconOnly?: boolean; selected?: boolean; side?: 'top' | 'bottom'
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Chip ref={anchor} icon={icon} chevron={chevron && !iconOnly} selected={selected} aria-label={label} className={iconOnly ? 'svp-chip-icon-only' : undefined} onClick={() => { setOpen((o) => !o) }}>{children}</Chip>
      <Popover open={open} onOpenChange={(next) => { setOpen(next) }} anchor={anchor} side={side} align="start" label={label} {...(width === undefined ? {} : { style: { width } })}>
        {content(() => { setOpen(false) })}
      </Popover>
    </>
  )
}

export const Sep = () => <span className="svp-vsep" role="separator" aria-orientation="vertical" />

/* ------------------------------------ aspect ------------------------------------ */

function Shape({ ratio, long }: { ratio: string; long: number }) {
  const { w, h } = ratioBox(ratio, long)
  return <i className="svp-arico" style={{ width: w, height: h }} aria-hidden="true" />
}

export function AspectChip({ values, value, onChange }: { values: readonly string[]; value: string | undefined; onChange: (value: string) => void }) {
  const shown = value ?? values[0] ?? ''
  return (
    <PopChip label={`${prt('aspect')}: ${shown}`} icon={<Shape ratio={shown} long={14} />} width={Math.max(176, Math.min(values.length, 5) * 66 + 16)}
      content={(close) => (
        <div className="svp-pop svp-aspect" style={{ width: 'auto' }}>
          <div className="svp-pop-head" id="svp-aspect-head">{prt('aspect')}</div>
           <div className="svp-ar-grid" style={{ gridTemplateColumns: `repeat(${Math.min(values.length, 5)}, 1fr)` }} role="radiogroup" aria-labelledby="svp-aspect-head" onKeyDown={(e) => { gridKeyDown(e, 5) }}>
            {values.map((v) => (
              <button key={v} type="button" role="radio" aria-checked={v === shown} aria-label={v} data-nav="" data-autofocus={v === shown ? '' : undefined} className="svp-ar"
                onClick={() => { onChange(v); close() }}>
                <span className="svp-ar-shape"><Shape ratio={v} long={20} /></span>{v}
              </button>
            ))}
          </div>
        </div>
      )}>
      <span className="svp-chip-val">{shown}</span>
    </PopChip>
  )
}

/* ------------------------------------ count ------------------------------------ */

export function CountChip({ range, value, onChange }: { range: CountRange; value: number; onChange: (value: number) => void }) {
  const items = Array.from({ length: range.max - range.min + 1 }, (_, i) => range.min + i)
  return (
    <Menu label={prt('count')} side="top" items={items.map((n) => ({ id: String(n), label: prt('countN', { n }), kind: 'radio' as const, checked: n === value }))} onSelect={(id) => { onChange(Number(id)) }}>
      <Chip aria-label={`${prt('count')}: ×${value}`}><span className="svp-chip-val">×{value}</span></Chip>
    </Menu>
  )
}

/* ------------------------------------ style ------------------------------------ */

interface StyleOption extends ComboboxOption { style?: StylePrompt }
const NO_STYLE = '__none__'

export function StyleChip({ styleId, onChange }: { styleId: string | undefined; onChange: (style: StylePrompt | undefined) => void }) {
  const current = STYLES.find((s) => s.id === styleId)
  const options: StyleOption[] = [{ value: NO_STYLE, label: prt('styleNone'), group: '' }, ...STYLES.map((s) => ({ value: s.id, label: s.name, group: s.category, keywords: `${s.tags.join(' ')} ${s.category}`, style: s }))]
  return (
    <Combobox<StyleOption> options={options} value={current?.id ?? NO_STYLE} label={prt('style')} placeholder={prt('styleSearch')} side="top" width={360} maxHeight={360}
      renderOption={(o, { selected }) => (
        <>
          <span className="dk-combo__label">{o.label}{o.style?.aspect !== undefined && <em className="svp-chip-dim"> · {o.style.aspect}</em>}</span>
          {selected && <IconCheck className="dk-combo__check" size={14} />}
        </>
      )}
      footer={<span className="svp-chip-dim">{prt('styleHint')}</span>}
      onChange={(value, o) => { onChange(value === NO_STYLE ? undefined : o.style) }}>
      <Chip icon={<IconStyle size={16} />} aria-label={`${prt('style')}: ${current?.name ?? prt('styleNone')}`} selected={current !== undefined}>
        {current === undefined ? prt('style') : <>{prt('style')} <span className="svp-chip-val">{current.name}</span></>}
      </Chip>
    </Combobox>
  )
}

/* ------------------------------------ reference ------------------------------------ */

export const ReferenceChip = ({ count, disabledReason, onOpen }: { count: number; disabledReason?: string | undefined; onOpen: (anchor: HTMLElement) => void }) => (
  <Chip icon={<IconImagePlus size={16} />} disabled={disabledReason !== undefined} title={disabledReason} aria-label={count > 0 ? prt('refsN', { n: count }) : prt('reference')} selected={count > 0}
    onClick={(e) => { onOpen(e.currentTarget) }}>
    {count > 0 ? prt('refsN', { n: count }) : prt('reference')}
  </Chip>
)

/* ------------------------------------ duration / enum / toggle ------------------------------------ */

export function DurationChip({ steps, value, onChange }: { steps: DurationSteps; value: number; onChange: (seconds: number) => void }) {
  // The Stepper walks positions in the allowed list (enums have gaps); the text shows the seconds.
  const at = Math.max(0, steps.steps.indexOf(value))
  return (
    <span className="svp-stepper">
      <IconTimer size={16} />
      <Stepper label={prt('duration')} value={at} min={0} max={steps.steps.length - 1} step={1} format={(i) => `${steps.steps[i] ?? value} s`}
        decrementLabel={prt('durationDec')} incrementLabel={prt('durationInc')} onChange={(i) => { onChange(steps.steps[i] ?? value) }} />
    </span>
  )
}

export function EnumChip({ label, icon, values, value, onChange }: { label: string; icon?: ReactNode; values: readonly string[]; value: string | undefined; onChange: (value: string) => void }) {
  const options: ChipSelectOption<string>[] = values.map((v) => ({ value: v, label: v }))
  return <ChipSelect<string> label={label} {...(icon === undefined ? {} : { icon })} value={value} options={options} onChange={onChange} side="top" renderValue={(o) => <span className="svp-chip-val">{o.label}</span>} />
}

export function ToggleChip({ label, icon, checked, onChange }: { label: string; icon: ReactNode; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="svp-toggle">
      {icon}<span>{label}</span>
      <Switch label={label} checked={checked} onChange={onChange} />
    </label>
  )
}
export const AudioChip = ({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) => <ToggleChip label={prt('audio')} icon={<IconAudio size={16} />} checked={checked} onChange={onChange} />
export const KeepMotionChip = ({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) => <ToggleChip label={prt('keepMotion')} icon={<IconMove size={16} />} checked={checked} onChange={onChange} />

/* ------------------------------------ segmented ------------------------------------ */

export function EditSegment({ value, onChange }: { value: EditMode; onChange: (mode: EditMode) => void }) {
  return (
    <SegmentedControl<EditMode> id="svp-edit-mode" label={prt('editMode')} value={value} onChange={onChange}
      options={[{ value: 'edit', label: prt('modeEdit') }, { value: 'inpaint', label: prt('modeInpaint') }, { value: 'expand', label: prt('modeExpand') }]} />
  )
}

export function ScaleSegment({ options, value, onChange }: { options: readonly ScaleOption[]; value: ParamValue | undefined; onChange: (value: ParamValue) => void }) {
  const current = options.find((o) => o.value === value) ?? options[0]!
  return (
    <SegmentedControl<string> id="svp-scale" label={prt('scale')} value={String(current.value)} onChange={(v) => { const o = options.find((x) => String(x.value) === v); if (o !== undefined) onChange(o.value) }}
      options={options.map((o) => ({ value: String(o.value), label: o.label }))} />
  )
}

/* ------------------------------------ slider chip ------------------------------------ */

export function SliderChip({ label, icon, value, min, max, step = 1, format, onChange }: {
  label: string; icon: ReactNode; value: number; min: number; max: number; step?: number; format: (v: number) => string; onChange: (v: number) => void
}) {
  return (
    <PopChip label={`${label}: ${format(value)}`} icon={icon} chevron={false} width={260}
      content={() => (
        <div className="svp-panel">
          <div className="svp-field">
            <span className="svp-flabel">{label}<b>{format(value)}</b></span>
            <Slider label={label} value={value} min={min} max={max} step={step} valueText={format} onChange={onChange} />
          </div>
        </div>
      )}>
      {label} <span className="svp-chip-val">{format(value)}</span>
    </PopChip>
  )
}
export const CreativityIcon = () => <IconGauge size={16} />

/* ------------------------------------ params popover ------------------------------------ */

const numberText = (v: number): string => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100))

function ParamField({ spec, value, onChange, onClear }: { spec: ParamSpec; value: ParamValue | undefined; onChange: (v: ParamValue) => void; onClear: () => void }) {
  const id = `svp-param-${spec.key}`
  switch (spec.type) {
    case 'enum': {
      const current = typeof value === 'string' ? value : (spec.default ?? spec.values[0] ?? '')
      if (spec.values.length <= 6) {
        return (
          <div className="svp-field" role="group" aria-label={spec.label}>
            <span className="svp-flabel">{spec.label}</span>
            <div className="svp-opts">{spec.values.map((v) => <button key={v} type="button" className="svp-opt" aria-pressed={v === current} onClick={() => { onChange(v) }}>{v}</button>)}</div>
          </div>
        )
      }
      return (
        <div className="svp-field"><label htmlFor={id}>{spec.label}</label>
          <div className="svp-inp"><select id={id} value={current} onChange={(e) => { onChange(e.target.value) }}>{spec.values.map((v) => <option key={v} value={v}>{v}</option>)}</select></div>
        </div>
      )
    }
    case 'boolean':
      return <div className="svp-field svp-field--row"><span>{spec.label}</span><Switch label={spec.label} checked={typeof value === 'boolean' ? value : spec.default === true} onChange={onChange} /></div>
    case 'integer':
    case 'number': {
      if (spec.max - spec.min > 100_000 && spec.default === undefined) {
        return (
          <div className="svp-field"><label htmlFor={id}>{spec.label}</label>
            <div className="svp-inp"><input id={id} type="number" inputMode="numeric" min={spec.min} max={spec.max} placeholder={prt('seedRandom')} value={typeof value === 'number' ? String(value) : ''}
              onChange={(e) => { const raw = e.target.value.trim(); if (raw === '') onClear(); else { const n = Math.floor(Number(raw)); if (Number.isFinite(n)) onChange(Math.min(spec.max, Math.max(spec.min, n))) } }} /></div>
          </div>
        )
      }
      const current = typeof value === 'number' ? value : (spec.default ?? spec.min)
      const span = spec.max - spec.min
      if (spec.type === 'integer' && span <= 8) {
        return (
          <div className="svp-field" role="group" aria-label={spec.label}>
            <span className="svp-flabel">{spec.label}</span>
            <div className="svp-opts">{Array.from({ length: span + 1 }, (_, i) => spec.min + i).map((n) => <button key={n} type="button" className="svp-opt" aria-pressed={n === current} onClick={() => { onChange(n) }}>{n}</button>)}</div>
          </div>
        )
      }
      const step = spec.type === 'integer' ? 1 : (spec.step ?? span / 100)
      return (
        <div className="svp-field">
          <span className="svp-flabel">{spec.label}<b>{numberText(current)}</b></span>
          <Slider label={spec.label} value={current} min={spec.min} max={spec.max} step={step} valueText={numberText} onChange={(n) => { onChange(spec.type === 'integer' ? Math.round(n) : n) }} />
        </div>
      )
    }
    case 'text':
      return (
        <div className="svp-field"><label htmlFor={id}>{spec.label}</label>
          <div className="svp-inp"><input id={id} type="text" value={typeof value === 'string' ? value : (spec.default ?? '')} onChange={(e) => { onChange(e.target.value) }} /></div>
        </div>
      )
  }
}

export function ParamsChip({ specs, params, negative, onParam, onNegative }: {
  specs: readonly ParamSpec[]; params: Readonly<Record<string, ParamValue>>; negative: { enabled: boolean; value: string }; onParam: (key: string, value: ParamValue | undefined) => void; onNegative: (value: string) => void
}) {
  const shown = specs.filter((s) => isVisible(s, params as Record<string, ParamValue>, specs))
  const dirty = shown.some((s) => params[s.key] !== undefined) || negative.value !== ''
  return (
    <PopChip label={prt('params')} icon={<IconSettings size={16} />} iconOnly chevron={false} selected={dirty} width={320}
      content={() => (
        <div className="svp-panel" style={{ width: 'auto' }}>
          {negative.enabled && (
            <div className="svp-field"><label htmlFor="svp-negative">{prt('negative')}</label>
              <div className="svp-inp"><textarea id="svp-negative" rows={2} placeholder={prt('negativeHint')} value={negative.value} onChange={(e) => { onNegative(e.target.value) }} /></div>
            </div>
          )}
          {shown.map((s) => <ParamField key={s.key} spec={s} value={params[s.key]} onChange={(v) => { onParam(s.key, v) }} onClear={() => { onParam(s.key, undefined) }} />)}
          {shown.length === 0 && !negative.enabled && <div className="svp-empty">{prt('paramsEmpty')}</div>}
        </div>
      )} />
  )
}

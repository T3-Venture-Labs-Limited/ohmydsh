// Model chip + searchable picker: rows grouped Subscriptions / provider, name + provider id, one line of description, capability badges
// and price ("Included" on subscriptions). Rows of a provider without a key are dimmed with an "Add key" pill that opens Studio settings.
import { useMemo } from 'react'
import { Chip, Combobox, type ComboboxOption } from '../../kit/index.js'
import type { ModelDescriptor } from '../workbench/types.js'
import { prt } from './i18n.js'
import { IconCheck } from './icons.js'
import { isSubscription, monogram, type PickerEntry } from './models.js'
import { openStudioSettings } from './settings.js'

export function Mono({ label, large = false }: { label: string; large?: boolean }) {
  const { text, hue } = monogram(label)
  return <span className={large ? 'svp-mono svp-mono--lg' : 'svp-mono'} style={{ ['--svp-h' as string]: String(hue) }} aria-hidden="true" data-mono={text} />
}

interface Option extends ComboboxOption { entry: PickerEntry }

export function ModelPicker({ entries, current, onPick }: { entries: readonly PickerEntry[]; current: ModelDescriptor | undefined; onPick: (model: ModelDescriptor) => void }) {
  const options = useMemo<Option[]>(() => entries.map((entry) => ({
    value: entry.model.id, label: entry.model.label, group: entry.group, entry,
    keywords: `${entry.model.provider} ${entry.model.id} ${entry.badges.join(' ')} ${entry.alsoVia.join(' ')}`,
  })), [entries])
  const name = current?.label ?? prt('modelNone')
  return (
    <Combobox<Option> options={options} value={current?.id} label={prt('model')} placeholder={prt('modelSearch')} emptyText={prt('modelEmpty')} side="top" width={456} maxHeight={480}
      optionHeight={80} className="svp-model-pop"
      resultsText={(n) => prt('modelCount', { n })}
      renderOption={(o, { selected }) => {
        const e = o.entry
        return (
          <div className="svp-mrow" data-nokey={e.configured ? undefined : ''}>
            <Mono label={e.model.label} large />
            <span className="svp-mmain">
              <span className="svp-mname"><span>{e.model.label}</span><em>{e.model.provider}</em></span>
              <span className="svp-mdesc">{e.description}</span>
              <span className="svp-badges">
                {e.badges.map((b) => <span key={b} className="svp-badge">{b}</span>)}
                {e.price !== undefined && <span className="svp-badge" data-kind="price">{e.price}</span>}
                {e.alsoVia.length > 0 && <span className="svp-badge" data-kind="also">{prt('alsoVia', { providers: e.alsoVia.join(', ') })}</span>}
              </span>
            </span>
            {!e.configured && <span className="svp-addkey" title={isSubscription(e.model.provider) ? prt('noSignInHint') : prt('noKeyHint')}>{isSubscription(e.model.provider) ? prt('signIn') : prt('addKey')}</span>}
            {e.configured && selected && <IconCheck className="svp-mcheck" size={16} />}
          </div>
        )
      }}
      footer={(
        <div className="svp-pop svp-pop-foot" style={{ margin: 0, borderTop: 0, padding: '4px 6px 0', width: '100%', boxSizing: 'border-box' }}>
          <span>{prt('modelCount', { n: entries.length })}</span>
          <button type="button" className="svp-linkbtn" onClick={() => { openStudioSettings() }}>{prt('modelManage')} ↗</button>
        </div>
      )}
      onChange={(_value, o) => { if (o.entry.configured) onPick(o.entry.model); else openStudioSettings() }}>
      <Chip icon={current === undefined ? undefined : <Mono label={current.label} />} chevron aria-label={`${prt('model')}: ${name}`} selected={current !== undefined}>{name}</Chip>
    </Combobox>
  )
}

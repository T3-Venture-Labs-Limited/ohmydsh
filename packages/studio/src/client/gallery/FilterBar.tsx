// The Gallery's two-row filter bar (design 09/12): scope segments with counts + search, then kind chips, favourites, model, sort, tile size, ⋯.
import { forwardRef, useEffect, useMemo, useState, type ReactElement } from 'react'
import { Chip, ChipSelect, IconButton, Menu, Slider, TextField, SegmentedControl, type ChipSelectOption, type MenuEntry } from '../../kit/index.js'
import { GALLERY_SIZE, type GalleryFilters, type Scope } from '../page/studio-store.js'
import { IconClose, IconImage, IconVideo } from '../page/icons.js'
import { bytes } from '../workbench/format.js'
import type { ExtraFilters, ScopeCounts, ScopeKind } from './filters.js'
import { effectiveScope, scopeAvailability, type GalleryPatch } from './filters.js'
import { gt } from './i18n.js'
import { IconEllipsis, IconFolder, IconGridSmall, IconHeart, IconSearch, IconSort, IconSquare, IconTag } from './icons.js'

export interface ModelOption { value: string; label: string; group: string }

export interface FilterBarProps {
  filters: GalleryFilters
  scope: Scope
  counts: ScopeCounts | undefined
  extra: ExtraFilters
  /** Display name of the collection filter (the filter itself holds its id). */
  collectionName?: string | undefined
  models: readonly ModelOption[]
  selecting: boolean
  /** Masks and grown canvases from Edit are listed. */
  showHelpers: boolean
  onToggleHelpers: () => void
  stats: { count: number; bytes: number } | undefined
  onFilters: (patch: GalleryPatch) => void
  onExtra: (patch: Partial<ExtraFilters> | 'clear-pin') => void
  onToggleSelect: () => void
  onMenu: (id: 'tag' | 'collection' | 'import-files' | 'import-agent' | 'import-legacy' | 'spend') => void
}

const whyText = (kind: 'session' | 'workspace', why: string | undefined): string | undefined => {
  if (why === undefined) return undefined
  if (kind === 'session') return why === 'no-session' ? gt('scopeSessionNoSession') : gt('scopeSessionNone')
  return why === 'no-session' ? gt('scopeWorkspaceNoSession') : gt('scopeWorkspaceNone')
}

export const FilterBar = forwardRef<HTMLInputElement, FilterBarProps>(function FilterBar(props, searchRef) {
  const { filters, scope, counts, extra, collectionName, models, selecting, showHelpers, onToggleHelpers, stats, onFilters, onExtra, onToggleSelect, onMenu } = props
  const availability = scopeAvailability(scope)
  const shown: ScopeKind = effectiveScope(filters.scope, scope)

  // Search: typed locally, applied to the store (and so to the server query) 250 ms after the last keystroke.
  const [text, setText] = useState(filters.q ?? '')
  useEffect(() => { setText(filters.q ?? '') }, [filters.q])
  useEffect(() => {
    if (text.trim() === (filters.q ?? '')) return
    const id = setTimeout(() => { onFilters({ q: text.trim() === '' ? undefined : text.trim() }) }, 250)
    return () => { clearTimeout(id) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])

  const scopeOptions = [
    { value: 'all' as const, label: gt('scopeAll'), ...(counts === undefined ? {} : { count: counts.all }) },
    { value: 'workspace' as const, label: gt('scopeWorkspace'), disabled: !availability.workspace, ...(availability.workspace || availability.workspaceWhy === undefined ? {} : { title: whyText('workspace', availability.workspaceWhy)! }), ...(counts?.workspace === undefined ? {} : { count: counts.workspace }) },
    { value: 'session' as const, label: gt('scopeSession'), disabled: !availability.session, ...(availability.session || availability.sessionWhy === undefined ? {} : { title: whyText('session', availability.sessionWhy)! }), ...(counts?.session === undefined ? {} : { count: counts.session }) },
  ]

  const modelOptions: ChipSelectOption<string>[] = useMemo(() => [
    { value: '__any', label: gt('anyModel'), group: '' },
    ...models,
  ], [models])

  const menuItems: MenuEntry[] = [
    { id: 'select', label: gt('select'), kind: 'checkbox', checked: selecting },
    { id: 'helpers', label: gt('showHelpers'), description: gt('showHelpersHint'), kind: 'checkbox', checked: showHelpers },
    { id: 'nosession', label: gt('noSessionOnly'), kind: 'checkbox', checked: extra.noSession === true, disabled: shown !== 'all' || extra.pinWorkspace !== undefined },
    { type: 'separator', id: 's1' },
    { id: 'tag', label: gt('filterByTag') },
    { id: 'collection', label: gt('filterByCollection') },
    { type: 'separator', id: 's2' },
    { id: 'import-files', label: gt('importFiles') },
    { id: 'import-agent', label: gt('importAgent') },
    { id: 'import-legacy', label: gt('importLegacy') },
    { id: 'spend', label: gt('spend') },
    ...(stats === undefined ? [] : [{ type: 'separator' as const, id: 's3' }, { type: 'label' as const, id: 'stats', text: `${gt('stored', { size: bytes(stats.bytes) })} · ${gt('itemsN', { n: stats.count })}` }]),
  ]
  const onMenuSelect = (id: string): void => {
    if (id === 'select') onToggleSelect()
    else if (id === 'helpers') onToggleHelpers()
    else if (id === 'nosession') onExtra({ noSession: extra.noSession !== true })
    else onMenu(id as Parameters<FilterBarProps['onMenu']>[0])
  }

  const kindChip = (value: GalleryFilters['kind'], label: string, icon?: ReactElement): ReactElement => (
    <Chip className="svgal-chip" aria-pressed={filters.kind === value} selected={filters.kind === value} icon={icon} onClick={() => { onFilters({ kind: value }) }}>{label}</Chip>
  )

  const activeChips: ReactElement[] = []
  const removable = (key: string, label: string, icon: ReactElement, onRemove: () => void): void => {
    activeChips.push(
      <Chip key={key} className="svgal-chip svgal-chip--active" aria-pressed selected icon={icon} onClick={onRemove} title={gt('removeFilter')} aria-label={`${label}. ${gt('removeFilter')}`}>
        {label}<IconClose size={12} />
      </Chip>,
    )
  }
  if (extra.pinWorkspace !== undefined) removable('pin', gt('pinnedWorkspace', { name: extra.pinWorkspace.title }), <IconFolder size={14} />, () => { onExtra('clear-pin') })
  if (extra.noSession === true) removable('nosession', gt('noSessionChip'), <IconSquare size={14} />, () => { onExtra({ noSession: false }) })
  if (extra.tag !== undefined && extra.tag !== '') removable('tag', gt('tagChip', { name: extra.tag }), <IconTag size={14} />, () => { onExtra({ tag: '' }) })
  if (extra.collection !== undefined && extra.collection !== '') removable('collection', gt('collectionChip', { name: collectionName ?? extra.collection }), <IconFolder size={14} />, () => { onExtra({ collection: '' }) })

  return (
    <div className="svgal-bar" data-gallery-bar="">
      <div className="svgal-r1">
        <div className="svgal-scope">
          <SegmentedControl<ScopeKind> id="svgal-scope" sizing="content" label={gt('scopeLabel')} value={shown} options={scopeOptions} onChange={(value) => { onFilters({ scope: value }); if (extra.pinWorkspace !== undefined) onExtra('clear-pin') }} />
        </div>
        <span className="svgal-grow" />
        <div className="svgal-search">
          <TextField
            ref={searchRef}
            label={gt('searchLabel')}
            hideLabel
            type="search"
            icon={<IconSearch size={16} />}
            placeholder={gt('searchPrompts')}
            value={text}
            onChange={(event) => { setText(event.target.value) }}
            onKeyDown={(event) => { if (event.key === 'Escape') { if (text !== '') { event.stopPropagation(); setText('') } else (event.target as HTMLElement).blur() } }}
            data-gallery-search=""
          />
        </div>
      </div>
      <div className="svgal-r2">
        <div className="svgal-chips" role="group" aria-label={gt('kindLabel')}>
          {kindChip(undefined, gt('kindAll'))}
          {kindChip('image', gt('kindImages'), <IconImage size={14} />)}
          {kindChip('video', gt('kindVideos'), <IconVideo size={14} />)}
        </div>
        <span className="svgal-vsep" aria-hidden="true" />
        <Chip className="svgal-chip" aria-pressed={filters.favorite === true} selected={filters.favorite === true} icon={<IconHeart size={14} filled={filters.favorite === true} />} onClick={() => { onFilters({ favorite: filters.favorite === true ? undefined : true }) }}>{gt('favourites')}</Chip>
        <ChipSelect<string>
          label={gt('model')}
          placeholder={gt('model')}
          searchable
          side="bottom"
          width={300}
          className="svgal-chip"
          value={filters.model}
          options={modelOptions}
          renderValue={(option) => option.label}
          onChange={(value) => { onFilters({ model: value === '__any' ? undefined : value }) }}
        />
        {activeChips}
        <span className="svgal-grow" />
        <ChipSelect<GalleryFilters['sort']>
          label={gt('sortLabel')}
          icon={<IconSort size={14} />}
          side="bottom"
          align="end"
          className="svgal-chip"
          value={filters.sort}
          options={[{ value: 'newest', label: gt('sortNewest') }, { value: 'oldest', label: gt('sortOldest') }]}
          onChange={(value) => { onFilters({ sort: value }) }}
        />
        <div className="svgal-size">
          <IconGridSmall size={14} />
          <Slider label={gt('tileSize')} min={GALLERY_SIZE.min} max={GALLERY_SIZE.max} step={10} value={filters.size} valueText={(v) => `${String(v)} px`} onChange={(value) => { onFilters({ size: value }) }} />
          <IconSquare size={14} />
        </div>
        <Menu label={gt('more')} items={menuItems} onSelect={onMenuSelect} side="bottom" align="end">
          <IconButton label={gt('more')} icon={<IconEllipsis size={16} />} className="svgal-more" data-gallery-more="" />
        </Menu>
      </div>
    </div>
  )
})

// Floating bar while items are selected (design 12): "N selected · Download (zip) · Send to Edit/Video/Enhance · Make a video edit · Add to collection · Delete · Clear".
// It collapses by the room it has (the bar's own width, not the window's): everything inline → primary actions inline and the
// rest in ⋯ → icon-only primaries → only Download, ⋯, Delete and Clear. Nothing is ever clipped.
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { Menu, type MenuEntry } from '../../kit/index.js'
import { IconEdit, IconEnhance, IconVideo, IconClose } from '../page/icons.js'
import { gt } from './i18n.js'
import { IconDownload, IconEllipsis, IconFolderPlus, IconLayers, IconTrash } from './icons.js'
import type { SendTarget } from './send.js'

export interface SelectBarProps {
  count: number
  busy: boolean
  collections: readonly { id: string; name: string }[]
  onZip: () => void
  onSend: (target: SendTarget) => void
  onHyperFrames: () => void
  onCollection: (id: string | 'new') => void
  onMore: (id: 'tag' | 'favourite') => void
  onDelete: () => void
  onClear: () => void
}

/** How much of the bar is shown inline, by the width it has. 0 = everything, 3 = the bare minimum. */
export type SelectTier = 0 | 1 | 2 | 3
const TIER_MIN = [1160, 880, 420] as const

/** The tier for an available width. An unknown width (not measured yet, or no layout engine) shows everything. */
export function selectTier(width: number): SelectTier {
  if (!(width > 0)) return 0
  if (width >= TIER_MIN[0]) return 0
  if (width >= TIER_MIN[1]) return 1
  if (width >= TIER_MIN[2]) return 2
  return 3
}

function Action({ icon, label, onClick, disabled, danger, id }: { icon: ReactElement; label: string; onClick: () => void; disabled?: boolean; danger?: boolean; id?: string }): ReactElement {
  return (
    <button type="button" className={`svgal-act${danger === true ? ' is-danger' : ''}`} onClick={onClick} disabled={disabled} data-select-action={id} title={label} aria-label={label}>
      {icon}<span className="svgal-act-l">{label}</span>
    </button>
  )
}

function useWidth(ref: { current: HTMLElement | null }): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (el === null) return
    const read = (): void => { setWidth(el.getBoundingClientRect().width) }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => { observer.disconnect() }
  }, [ref])
  return width
}

export function SelectBar({ count, busy, collections, onZip, onSend, onHyperFrames, onCollection, onMore, onDelete, onClear }: SelectBarProps): ReactElement {
  const wrap = useRef<HTMLDivElement>(null)
  const tier = selectTier(useWidth(wrap))
  const collectionItems: MenuEntry[] = [
    ...collections.map((c) => ({ id: c.id, label: c.name })),
    ...(collections.length > 0 ? [{ type: 'separator' as const, id: 'sep' }] : []),
    { id: 'new', label: gt('newCollection') },
  ]

  // ⋯ menu: whatever the tier keeps off the bar, then tag / favourite.
  const overflow: MenuEntry[] = []
  if (tier >= 3) {
    overflow.push(
      { id: 'send:edit', label: gt('sendToEdit'), icon: <IconEdit size={15} /> },
      { id: 'send:video', label: gt('sendToVideo'), icon: <IconVideo size={15} /> },
      { id: 'send:enhance', label: gt('sendToEnhance'), icon: <IconEnhance size={15} /> },
    )
  }
  if (tier >= 1) overflow.push({ id: 'hyperframes', label: gt('makeVideoEdit'), icon: <IconLayers size={15} /> })
  if (tier >= 1) overflow.push({ type: 'section', id: 'collections', label: gt('addToCollection'), items: collectionItems.filter((e): e is Extract<MenuEntry, { label: unknown }> => 'label' in e).map((e) => ({ ...e, id: `collection:${e.id}` })) })
  overflow.push({ type: 'separator', id: 'sep-more' }, { id: 'tag', label: gt('addTag') }, { id: 'favourite', label: gt('favouriteAll') })
  const onOverflow = (id: string): void => {
    if (id.startsWith('send:')) onSend(id.slice(5) as SendTarget)
    else if (id.startsWith('collection:')) onCollection(id.slice(11))
    else if (id === 'hyperframes') onHyperFrames()
    else onMore(id as 'tag' | 'favourite')
  }

  return (
    <div className="svgal-select-wrap" ref={wrap}>
      <div className="svgal-select" role="toolbar" aria-label={gt('selectionActions')} data-gallery-selectbar="" data-tier={tier}>
        <b className="svgal-select-n" aria-live="polite">{gt('selectedN', { n: count })}</b>
        <div className="svgal-select-acts">
          <Action id="zip" icon={<IconDownload size={15} />} label={gt('downloadZip')} onClick={onZip} disabled={busy} />
          {tier < 3 && <Action id="edit" icon={<IconEdit size={15} />} label={gt('sendToEdit')} onClick={() => { onSend('edit') }} />}
          {tier < 3 && <Action id="video" icon={<IconVideo size={15} />} label={gt('sendToVideo')} onClick={() => { onSend('video') }} />}
          {tier < 3 && <Action id="enhance" icon={<IconEnhance size={15} />} label={gt('sendToEnhance')} onClick={() => { onSend('enhance') }} />}
          {tier < 1 && <Action id="hyperframes" icon={<IconLayers size={15} />} label={gt('makeVideoEdit')} onClick={onHyperFrames} />}
          {tier < 1 && (
            <Menu label={gt('addToCollection')} items={collectionItems} onSelect={(id) => { onCollection(id === 'new' ? 'new' : id) }} side="top" align="center">
              <button type="button" className="svgal-act" title={gt('addToCollection')} aria-label={gt('addToCollection')} data-select-action="collection"><IconFolderPlus size={15} /><span className="svgal-act-l">{gt('addToCollection')}</span></button>
            </Menu>
          )}
          <Menu label={gt('moreActions')} items={overflow} onSelect={onOverflow} side="top" align="center">
            <button type="button" className="svgal-act" title={gt('moreActions')} aria-label={gt('moreActions')} data-select-action="more"><IconEllipsis size={15} /></button>
          </Menu>
        </div>
        <span className="svgal-select-sep" aria-hidden="true" />
        <Action id="delete" icon={<IconTrash size={15} />} label={gt('delete')} onClick={onDelete} danger />
        <Action id="clear" icon={<IconClose size={15} />} label={gt('clear')} onClick={onClear} />
      </div>
    </div>
  )
}

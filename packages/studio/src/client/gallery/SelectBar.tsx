// Floating bar while items are selected (design 12): "N selected · Download (zip) · Send to Edit/Video/Enhance · Make a video edit · Add to collection · Delete · Clear".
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

function Action({ icon, label, onClick, disabled, danger, id }: { icon: ReactElement; label: string; onClick: () => void; disabled?: boolean; danger?: boolean; id?: string }): ReactElement {
  return (
    <button type="button" className={`svgal-act${danger === true ? ' is-danger' : ''}`} onClick={onClick} disabled={disabled} data-select-action={id} title={label}>
      {icon}<span className="svgal-act-l">{label}</span>
    </button>
  )
}

export function SelectBar({ count, busy, collections, onZip, onSend, onHyperFrames, onCollection, onMore, onDelete, onClear }: SelectBarProps): ReactElement {
  const collectionItems: MenuEntry[] = [
    ...collections.map((c) => ({ id: c.id, label: c.name })),
    ...(collections.length > 0 ? [{ type: 'separator' as const, id: 'sep' }] : []),
    { id: 'new', label: gt('newCollection') },
  ]
  const moreItems: MenuEntry[] = [{ id: 'tag', label: gt('addTag') }, { id: 'favourite', label: gt('favouriteAll') }]
  return (
    <div className="svgal-select-wrap">
    <div className="svgal-select" role="toolbar" aria-label={gt('selectionActions')} data-gallery-selectbar="">
      <b className="svgal-select-n" aria-live="polite">{gt('selectedN', { n: count })}</b>
      <div className="svgal-select-acts">
        <Action id="zip" icon={<IconDownload size={15} />} label={gt('downloadZip')} onClick={onZip} disabled={busy} />
        <Action id="edit" icon={<IconEdit size={15} />} label={gt('sendToEdit')} onClick={() => { onSend('edit') }} />
        <Action id="video" icon={<IconVideo size={15} />} label={gt('sendToVideo')} onClick={() => { onSend('video') }} />
        <Action id="enhance" icon={<IconEnhance size={15} />} label={gt('sendToEnhance')} onClick={() => { onSend('enhance') }} />
        <Action id="hyperframes" icon={<IconLayers size={15} />} label={gt('makeVideoEdit')} onClick={onHyperFrames} />
        <Menu label={gt('addToCollection')} items={collectionItems} onSelect={(id) => { onCollection(id === 'new' ? 'new' : id) }} side="top" align="center">
          <button type="button" className="svgal-act" title={gt('addToCollection')} data-select-action="collection"><IconFolderPlus size={15} /><span className="svgal-act-l">{gt('addToCollection')}</span></button>
        </Menu>
        <Menu label={gt('moreActions')} items={moreItems} onSelect={(id) => { onMore(id as 'tag' | 'favourite') }} side="top" align="center">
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

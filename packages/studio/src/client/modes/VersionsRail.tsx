// The rail of a source view: the source and the results made from it ("Versions"). Same look as the stage's Recent rail; click shows that
// version, arrows walk the list. Edit lists oldest first (Source, v1, v2…), Enhance and Restyle newest first.
import { useRef, type KeyboardEvent } from 'react'
import { posterUrl, thumbUrl } from '../workbench/api.js'
import type { AssetRecord } from '../workbench/types.js'
import { IconArrowRight } from '../page/icons.js'
import { setGallery, setMode, type GalleryFilters } from '../page/studio-store.js'
import { DRAG_MIME } from '../prompt/AttachmentTiles.js'
import { ts } from '../stage/i18n.js'
import { tm } from './i18n.js'

export interface RailEntry { asset: AssetRecord; label: string; /** This is the mode's current source input. */ current?: boolean }

export interface VersionsRailProps {
  entries: readonly RailEntry[]
  selectedId: string | undefined
  onPick: (entry: RailEntry) => void
  /** Kind filter of the "All in Gallery" link. */
  galleryKind?: AssetRecord['kind'] | undefined
}

export function VersionsRail({ entries, selectedId, onPick, galleryKind }: VersionsRailProps) {
  const list = useRef<HTMLDivElement>(null)
  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('button[data-rail-item]') ?? [])]
    if (buttons.length === 0) return
    event.preventDefault()
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : Math.min(buttons.length - 1, Math.max(0, (at < 0 ? 0 : at) + step))
    buttons[next]?.focus()
  }
  if (entries.length === 0) return null
  return (
    <nav className="svs-rail svm-rail" aria-label={tm('versionsAria')} data-rail="" data-versions="">
      <h2 className="svs-rail-h">{tm('versions')}</h2>
      <div ref={list} className="svs-rail-list" role="list" onKeyDown={onKey}>
        {entries.map((entry) => {
          const selected = entry.asset.id === selectedId
          return (
            <div key={entry.asset.id} role="listitem" className="svs-rail-li">
            <button type="button" data-rail-item="" data-asset-id={entry.asset.id} data-label={entry.label} data-current={entry.current === true ? 'true' : undefined}
              className={`svs-rail-i${selected ? ' is-selected' : ''}`} aria-current={selected ? 'true' : undefined}
              aria-label={tm('versionItem', { label: entry.label, note: entry.current === true ? ` (${tm('sourceNow')})` : '' })} title={entry.asset.prompt ?? entry.label}
              draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG_MIME, entry.asset.id); e.dataTransfer.effectAllowed = 'copy' }}
              onClick={() => { onPick(entry) }}>
              <img src={entry.asset.kind === 'video' ? posterUrl(entry.asset.id) : thumbUrl(entry.asset.id, 128)} alt="" loading="lazy" decoding="async" draggable={false} />
              <span className="svm-rail-b">{entry.label}</span>
              {entry.current === true && <span className="svm-rail-dot" aria-hidden="true" />}
            </button>
            </div>
          )
        })}
      </div>
      <button type="button" className="svs-rail-foot" data-rail-gallery="" onClick={() => { setGallery(galleryKind === undefined ? ({ kind: undefined } as unknown as Partial<GalleryFilters>) : { kind: galleryKind }); setMode('gallery') }}>
        <span>{ts('allInGallery')}</span><IconArrowRight size={14} />
      </button>
    </nav>
  )
}

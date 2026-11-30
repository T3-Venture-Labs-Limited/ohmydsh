// Tiles above the text area: Reference(s), Start frame / End frame, Source image / video. A tile is a thumbnail with × and a caption, or an
// empty dashed drop target. Click opens the slot picker; files and gallery thumbnails (drag from the recent rail) can be dropped on it.
import { useState, type DragEvent } from 'react'
import { fileUrl, posterUrl, thumbUrl } from '../workbench/api.js'
import type { ModeDraft } from '../page/studio-store.js'
import type { AssetRecord } from '../workbench/types.js'
import { prt } from './i18n.js'
import { IconClose, IconImagePlus, IconSpinner, IconVideo } from './icons.js'
import { slotAssetIds, type AssetLookup, type SlotSpec } from './logic.js'

/** MIME used by the stage's recent rail and the old tray when dragging an asset (see workbench/tray.tsx). */
export const DRAG_MIME = 'application/x-studio-asset'
export const hasDroppable = (types: readonly string[] | DOMStringList): boolean => [...types].includes('Files') || [...types].includes(DRAG_MIME)

export interface TileHandlers {
  onOpen: (slot: SlotSpec, anchor: HTMLElement) => void
  onRemove: (slot: SlotSpec, assetId: string) => void
  onFiles: (slot: SlotSpec, files: File[]) => void
  onAssetId: (slot: SlotSpec, assetId: string) => void
}

function dropProps(slot: SlotSpec, h: TileHandlers, setOver: (v: boolean) => void) {
  return {
    onDragOver: (e: DragEvent) => { if (slot.disabled === undefined && hasDroppable(e.dataTransfer.types)) { e.preventDefault(); e.stopPropagation(); setOver(true) } },
    onDragLeave: () => { setOver(false) },
    onDrop: (e: DragEvent) => {
      setOver(false)
      if (slot.disabled !== undefined) return
      const id = e.dataTransfer.getData(DRAG_MIME)
      if (id !== '') { e.preventDefault(); e.stopPropagation(); h.onAssetId(slot, id) }
      else if (e.dataTransfer.files.length > 0) { e.preventDefault(); e.stopPropagation(); h.onFiles(slot, [...e.dataTransfer.files]) }
    },
  }
}

function FilledTile({ slot, asset, assetId, handlers, busy }: { slot: SlotSpec; asset: AssetRecord | undefined; assetId: string; handlers: TileHandlers; busy: boolean }) {
  const [over, setOver] = useState(false)
  const label = prt(slot.label)
  const video = asset?.kind === 'video'
  return (
    <div className="svp-tilewrap" data-slot={slot.id}>
      <button type="button" className="svp-tile svp-tile--filled" data-over={over ? '' : undefined} aria-label={prt('replaceTile', { slot: label })} title={asset?.title ?? asset?.prompt ?? label}
        onClick={(e) => { handlers.onOpen(slot, e.currentTarget) }} {...dropProps(slot, handlers, setOver)}>
        <img src={video ? posterUrl(assetId) : thumbUrl(assetId, 160)} alt="" draggable={false} />
        <span className="svp-tile-l">{slot.id === 'mask' ? label : video ? <><IconVideo size={10} /> {label}</> : label}</span>
        {busy && <span className="svp-tile-busy"><IconSpinner size={16} /></span>}
      </button>
      <button type="button" className="svp-tile-x" aria-label={prt('removeTile', { slot: label })} onClick={() => { handlers.onRemove(slot, assetId) }}><IconClose size={10} /></button>
    </div>
  )
}

function EmptyTile({ slot, handlers, busy }: { slot: SlotSpec; handlers: TileHandlers; busy: boolean }) {
  const [over, setOver] = useState(false)
  const label = prt(slot.label)
  const reason = slot.disabled === undefined ? undefined : prt(slot.disabled)
  return (
    <div className="svp-tilewrap" data-slot={slot.id}>
      <button type="button" className="svp-tile" disabled={slot.disabled !== undefined} data-over={over ? '' : undefined} aria-label={reason === undefined ? prt('addTile', { slot: label }) : `${label}: ${reason}`} title={reason ?? prt('dropHere')}
        onClick={(e) => { handlers.onOpen(slot, e.currentTarget) }} {...dropProps(slot, handlers, setOver)}>
        {busy ? <IconSpinner size={16} /> : <IconImagePlus size={16} />}
        <span className="svp-tile-l">{label}</span>
      </button>
    </div>
  )
}

export function AttachmentTiles({ slots, draft, lookup, busySlot, handlers }: { slots: readonly SlotSpec[]; draft: ModeDraft; lookup: AssetLookup; busySlot: string | undefined; handlers: TileHandlers }) {
  const tiles = slots.flatMap((slot) => {
    const ids = slotAssetIds(slot, draft)
    const out = ids.map((id) => <FilledTile key={`${slot.id}-${id}`} slot={slot} assetId={id} asset={lookup(id)} handlers={handlers} busy={false} />)
    const room = slot.multiple ? ids.length < slot.max : ids.length === 0
    if (room && (slot.showEmpty || (slot.multiple && ids.length > 0)) ) out.push(<EmptyTile key={`${slot.id}-add`} slot={slot} handlers={handlers} busy={busySlot === slot.id} />)
    return out
  })
  if (tiles.length === 0) return null
  return <div className="svp-attach" role="group" aria-label={prt('attach')} data-attachments="">{tiles}</div>
}
export { fileUrl }

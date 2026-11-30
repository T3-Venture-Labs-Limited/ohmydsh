// One image on the stage: the picture (click opens the lightbox), hover quick actions (♡, ⋯ menu, Upscale / Video / Edit, Download), and the
// generating placeholder tile (same size, shimmer, per-tile progress).
import { useState } from 'react'
import { Menu, type MenuEntry } from '../../kit/index.js'
import { fileUrl, thumbUrl } from '../workbench/api.js'
import type { AssetRecord } from '../workbench/types.js'
import { IconEdit, IconSpinner, IconVideo } from '../page/icons.js'
import { copyImage, downloadAsset, sendAssetTo, toggleFav } from './actions.js'
import { ts } from './i18n.js'
import { IconDownload, IconHeart, IconImagePlus, IconMore, IconOpen, IconTrash, IconUpscale, IconCopy } from './icons.js'
import { errorMessage, toast } from './toast.js'

export interface TileProps {
  asset: AssetRecord
  index: number
  total: number
  width: number
  height: number
  /** True when this is the only result: use the original file instead of a thumbnail. */
  large: boolean
  onOpen: (asset: AssetRecord) => void
  onDelete: (asset: AssetRecord) => void
  /** The tile the user touched last: the batch-level "Send to" buttons act on it. */
  onFocusTile?: ((asset: AssetRecord) => void) | undefined
  active?: boolean
}

type MenuId = 'open' | 'copy' | 'download' | 'reference' | 'delete'

export function ResultTile({ asset, index, total, width, height, large, onOpen, onDelete, onFocusTile, active }: TileProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const label = ts('tileAria', { i: index + 1, n: total })
  const items: MenuEntry[] = [
    { id: 'open', label: ts('open'), icon: <IconOpen size={15} /> },
    { id: 'copy', label: ts('copyImage'), icon: <IconCopy size={15} /> },
    { id: 'download', label: ts('download'), icon: <IconDownload size={15} /> },
    { id: 'reference', label: ts('useAsReference'), icon: <IconImagePlus size={15} /> },
    { type: 'separator', id: 'sep' },
    { id: 'delete', label: ts('delete'), icon: <IconTrash size={15} />, danger: true },
  ]
  const run = (id: string): void => {
    switch (id as MenuId) {
      case 'open': onOpen(asset); break
      case 'copy': void copyImage(asset).then((ok) => { toast(ok ? ts('imageCopied') : ts('copyFailed'), ok ? 'ok' : 'error') }); break
      case 'download': downloadAsset(asset); break
      case 'reference': sendAssetTo('reference', asset); break
      case 'delete': onDelete(asset); break
    }
  }
  const touch = (): void => { onFocusTile?.(asset) }
  return (
    <figure className="svs-tile" role="listitem" style={{ width, height }} data-asset-id={asset.id} data-favorite={asset.favorite ? 'true' : 'false'} data-menu-open={menuOpen ? 'true' : undefined} data-active={active === true ? 'true' : undefined} onMouseEnter={touch} onFocus={touch}>
      <button type="button" className="svs-tile-open" aria-label={`${label}: ${ts('openImage')}`} onClick={() => { onOpen(asset) }}>
        {failed
          ? <span className="svs-tile-broken">{ts('missing')}</span>
          : <img src={large ? fileUrl(asset.id) : thumbUrl(asset.id, 1024)} alt={asset.title ?? asset.prompt ?? label} draggable={false} decoding="async" onError={() => { setFailed(true) }} />}
      </button>
      <div className="svs-q">
        <button type="button" className="svs-q-round svs-q-fav" aria-pressed={asset.favorite} aria-label={asset.favorite ? ts('unfavourite') : ts('favourite')} onClick={() => { void toggleFav(asset).catch((e: unknown) => { toast(errorMessage(e, ts('copyFailed')), 'error') }) }}>
          <IconHeart size={15} filled={asset.favorite} />
        </button>
        <div className="svs-q-more">
          <Menu label={ts('more')} items={items} onSelect={run} side="bottom" align="end" onOpenChange={setMenuOpen}>
            <button type="button" className="svs-q-round" aria-label={ts('more')}><IconMore size={16} /></button>
          </Menu>
        </div>
        <div className="svs-q-pills">
          <button type="button" className="svs-q-pill" onClick={() => { sendAssetTo('enhance', asset) }}><IconUpscale size={14} /><span>{ts('upscale')}</span></button>
          <button type="button" className="svs-q-pill" onClick={() => { sendAssetTo('video', asset) }}><IconVideo size={14} /><span>{ts('video')}</span></button>
          <button type="button" className="svs-q-pill" onClick={() => { sendAssetTo('edit', asset) }}><IconEdit size={14} /><span>{ts('edit')}</span></button>
        </div>
        <button type="button" className="svs-q-round svs-q-dl" aria-label={ts('download')} onClick={() => { downloadAsset(asset) }}><IconDownload size={15} /></button>
      </div>
    </figure>
  )
}

/** A tile still to come: same size, shimmer, "Generating" pill and a thin progress bar. */
export function PendingTile({ width, height, progress, label, index }: { width: number; height: number; progress: number | undefined; label: string; index: number }) {
  const pct = progress === undefined ? undefined : Math.round(progress * 100)
  return (
    <div className="svs-tile svs-tile-pending" role="listitem" style={{ width, height }} data-pending="true" data-index={index} aria-busy="true">
      <span className="svs-shimmer" aria-hidden="true" />
      <span className="svs-gen-pill"><IconSpinner size={13} className="svs-spin" />{label}</span>
      <span className={`svs-gen-bar${pct === undefined ? ' is-indeterminate' : ''}`} aria-hidden="true"><i style={pct === undefined ? undefined : { width: `${String(pct)}%` }} /></span>
    </div>
  )
}

/** A finished tile whose record is still loading. */
/** `item`: it sits in the result grid (role=list), so it is a list item. */
export function SkeletonTile({ width, height, item }: { width: number; height: number; item?: boolean }) {
  return <div className="svs-tile svs-tile-skeleton" {...(item === true ? { role: 'listitem' } : {})} style={{ width, height }} aria-busy="true"><span className="svs-shimmer" aria-hidden="true" /></div>
}


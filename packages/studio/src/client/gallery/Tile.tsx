// One gallery tile: thumbnail, favourite dot, hover/focus overlay (checkbox, heart, quick actions), video badge and hover preview.
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactElement } from 'react'
import type { AssetRecord } from '../workbench/types.js'
import { fileUrl, posterUrl, thumbUrl } from '../workbench/api.js'
import { duration } from '../workbench/format.js'
import { IconCheck, IconEdit, IconEnhance, IconImage, IconRestyle, IconVideo } from '../page/icons.js'
import { gt } from './i18n.js'
import { IconDownload, IconHeart, IconPlay } from './icons.js'
import type { SendTarget } from './send.js'

export interface TileProps {
  asset: AssetRecord
  x: number
  w: number
  h: number
  selected: boolean
  /** Select mode: checkboxes everywhere, a click toggles instead of opening. */
  selecting: boolean
  /** The roving-tabindex tile (the one Tab lands on). */
  active: boolean
  onClick: (asset: AssetRecord, event: MouseEvent) => void
  onCheck: (asset: AssetRecord, event: MouseEvent) => void
  onFocusTile: (id: string) => void
  onFav: (asset: AssetRecord) => void
  onQuick: (target: SendTarget, asset: AssetRecord) => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>, asset: AssetRecord) => void
}

/** Same type the prompt box accepts (prompt/AttachmentTiles.tsx DRAG_MIME): drop a tile on the prompt to attach it. */
export const DRAG_MIME = 'application/x-studio-asset'
const titleOf = (asset: AssetRecord): string => asset.title ?? asset.prompt ?? gt('untitled')
/** Hover preview delay: scrolling past a video must not start downloading it. */
const PREVIEW_DELAY_MS = 250

export function Tile({ asset, x, w, h, selected, selecting, active, onClick, onCheck, onFocusTile, onFav, onQuick, onKeyDown }: TileProps) {
  const [failed, setFailed] = useState(false)
  const [preview, setPreview] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const video = asset.kind === 'video'
  const tab = active ? 0 : -1

  const startPreview = (): void => {
    if (!video || timer.current !== undefined || preview) return
    timer.current = setTimeout(() => { timer.current = undefined; setPreview(true) }, PREVIEW_DELAY_MS)
  }
  const stopPreview = (): void => {
    if (timer.current !== undefined) { clearTimeout(timer.current); timer.current = undefined }
    setPreview(false)
  }
  useEffect(() => () => { if (timer.current !== undefined) clearTimeout(timer.current) }, [])

  const quick: { target: SendTarget; label: string; icon: ReactElement }[] = video
    ? [{ target: 'video', label: gt('qaVideo'), icon: <IconVideo size={15} /> }, { target: 'restyle', label: gt('qaRestyle'), icon: <IconRestyle size={15} /> }, { target: 'enhance', label: gt('qaEnhance'), icon: <IconEnhance size={15} /> }]
    : [{ target: 'edit', label: gt('qaEdit'), icon: <IconEdit size={15} /> }, { target: 'video', label: gt('qaVideo'), icon: <IconVideo size={15} /> }, { target: 'enhance', label: gt('qaEnhance'), icon: <IconEnhance size={15} /> }]

  return (
    <div
      className="svgal-t"
      style={{ left: x, width: w, height: h }}
      data-asset-id={asset.id}
      draggable
      onDragStart={(event) => { event.dataTransfer.setData(DRAG_MIME, asset.id); event.dataTransfer.effectAllowed = 'copy' }}
      data-kind={asset.kind}
      data-picked={selected ? '' : undefined}
      data-selecting={selecting ? '' : undefined}
      data-fav={asset.favorite ? '' : undefined}
      onMouseEnter={startPreview}
      onMouseLeave={stopPreview}
      onFocus={startPreview}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) stopPreview() }}
    >
      <button
        type="button"
        className="svgal-open"
        tabIndex={tab}
        data-tile-open=""
        aria-label={video ? `${gt('openItem', { title: titleOf(asset) })}. ${gt('videoDuration', { time: duration(asset.durationMs) })}` : gt('openItem', { title: titleOf(asset) })}
        aria-pressed={selecting ? selected : undefined}
        onClick={(event) => { onClick(asset, event) }}
        onFocus={() => { onFocusTile(asset.id) }}
        onKeyDown={(event) => { onKeyDown(event, asset) }}
      >
        {failed
          ? <span className="svgal-broken">{video ? <IconVideo size={22} /> : <IconImage size={22} />}</span>
          : <img src={video ? posterUrl(asset.id) : thumbUrl(asset.id, 480)} alt="" decoding="async" draggable={false} onError={() => { setFailed(true) }} />}
        {preview && <video className="svgal-preview" src={fileUrl(asset.id)} muted loop autoPlay playsInline preload="none" aria-hidden="true" />}
      </button>
      <span className="svgal-q" aria-hidden="true" />
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label={selected ? gt('deselectItem') : gt('selectItem')}
        className="svgal-chk"
        tabIndex={tab}
        onClick={(event) => { event.stopPropagation(); onCheck(asset, event) }}
      >
        {selected && <IconCheck size={14} />}
      </button>
      {asset.favorite && <span className="svgal-favdot" aria-hidden="true"><IconHeart size={16} filled /></span>}
      <button
        type="button"
        className="svgal-heart"
        tabIndex={tab}
        aria-pressed={asset.favorite}
        aria-label={asset.favorite ? gt('unfavourite') : gt('favourite')}
        title={asset.favorite ? gt('unfavourite') : gt('favourite')}
        onClick={(event) => { event.stopPropagation(); onFav(asset) }}
      >
        <IconHeart size={16} filled={asset.favorite} />
      </button>
      {video && <span className="svgal-badge" aria-hidden="true"><IconPlay size={10} />{duration(asset.durationMs)}</span>}
      <div className="svgal-qa">
        <div className="svgal-qa-l">
          {quick.map((q) => (
            <button key={q.target} type="button" className="svgal-qbtn" tabIndex={tab} aria-label={q.label} title={q.label} onClick={(event) => { event.stopPropagation(); onQuick(q.target, asset) }}>{q.icon}</button>
          ))}
        </div>
        <a className="svgal-qbtn" tabIndex={tab} href={fileUrl(asset.id)} download={`${asset.id}.${asset.ext}`} aria-label={gt('qaDownload')} title={gt('qaDownload')} onClick={(event) => { event.stopPropagation() }}><IconDownload size={15} /></a>
      </div>
    </div>
  )
}

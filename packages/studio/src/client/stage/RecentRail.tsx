// Recent results of this mode in the current scope: ~12 thumbnails on the right edge (a strip when narrow). Click puts that result's batch on the stage,
// arrows walk, a live insert shows up as soon as the host announces a new asset. "All in Gallery" opens the Gallery filtered to this kind.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { api, thumbUrl } from '../workbench/api.js'
import { assetCache, cacheAssets, matches } from '../workbench/gallery-data.js'
import { duration } from '../workbench/format.js'
import { onAsset } from '../workbench/live.js'
import { useStore } from '../workbench/store.js'
import type { AssetQuery, AssetRecord, MediaKind } from '../workbench/types.js'
import { IconArrowRight } from '../page/icons.js'
import { setGallery, setMode, setStage, useStudio, type GalleryFilters, type MakeMode, type Scope } from '../page/studio-store.js'
import { isResultFor, scopeQuery } from './batch.js'
import { HELPER_TAGS } from '../gallery/helpers.js'
import { DRAG_MIME } from '../prompt/AttachmentTiles.js'
import { ts } from './i18n.js'

export const RAIL_LIMIT = 12
const FETCH = 36

/** The media kind a mode's results have (enhance can be either: no filter). */
export function modeKind(mode: MakeMode): MediaKind | undefined {
  return mode === 'video' || mode === 'restyle' ? 'video' : mode === 'enhance' ? undefined : 'image'
}

export function railQuery(mode: MakeMode, scope: Scope): AssetQuery {
  const kind = modeKind(mode)
  return { ...scopeQuery(scope), ...(kind === undefined ? {} : { kind }), excludeTags: [...HELPER_TAGS], sort: 'newest' }
}

/** Does a (live) asset belong in this rail? Same scope + kind filter as the query, and the operation that makes it a result of the mode. */
export const belongsInRail = (asset: AssetRecord, mode: MakeMode, query: AssetQuery): boolean => isResultFor(asset, mode) && matches(asset, query)

export function useRecent(mode: MakeMode, scope: Scope, limit = RAIL_LIMIT): AssetRecord[] {
  const [items, setItems] = useState<AssetRecord[]>([])
  const cache = useStore(assetCache, (s) => s)
  const query = useMemo(() => railQuery(mode, scope), [mode, scope.sessionId, scope.workspaceRoot, scope.source]) // eslint-disable-line react-hooks/exhaustive-deps
  const key = JSON.stringify([mode, query])
  const generation = useRef(0)

  useEffect(() => {
    const mine = ++generation.current
    setItems([])
    api.assets(query, { limit: FETCH }).then((page) => {
      if (mine !== generation.current) return
      cacheAssets(page.items)
      setItems(page.items.filter((a) => isResultFor(a, mode)).slice(0, limit))
    }, () => undefined)
  }, [key, limit]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => onAsset((asset) => {
    cacheAssets([asset])
    setItems((prev) => {
      const without = prev.filter((p) => p.id !== asset.id)
      if (!belongsInRail(asset, mode, query)) return without.length === prev.length ? prev : without
      return [asset, ...without].slice(0, limit)
    })
  }), [key, limit]) // eslint-disable-line react-hooks/exhaustive-deps

  // Take cached updates (favourite, deleted) into account without refetching.
  return useMemo(() => items.map((i) => cache[i.id] ?? i).filter((i) => i.deletedAt === undefined), [items, cache])
}

export interface RecentRailProps {
  mode: MakeMode
  scope: Scope
  limit?: number
  /** What a click does; default: put the batch the result belongs to on the stage. */
  onPick?: ((asset: AssetRecord, siblings: readonly AssetRecord[]) => void) | undefined
  /** Selected asset id; default: the first asset on the mode's stage. */
  selectedId?: string | undefined
  /** Hide the "All in Gallery" link. */
  hideGalleryLink?: boolean
}

/** Default pick: the clicked result's batch (assets of the same job in the rail) goes on the stage, else just that asset. */
export function pickOnStage(mode: MakeMode, asset: AssetRecord, siblings: readonly AssetRecord[]): void {
  const batch = asset.jobId === undefined ? [] : siblings.filter((s) => s.jobId === asset.jobId)
  const ids = batch.length > 1 ? batch.map((b) => b.id) : [asset.id]
  // The clicked one first so the rail ring and the lightbox start on it.
  setStage(mode, { jobIds: [], assetIds: [asset.id, ...ids.filter((id) => id !== asset.id)] })
}

export function RecentRail({ mode, scope, limit, onPick, selectedId, hideGalleryLink }: RecentRailProps) {
  const items = useRecent(mode, scope, limit)
  const staged = useStudio((s) => s.stage[mode].assetIds[0])
  const selected = selectedId ?? staged
  const list = useRef<HTMLDivElement>(null)
  const kind = modeKind(mode)

  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const keys = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End']
    if (!keys.includes(event.key)) return
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('button[data-rail-item]') ?? [])]
    if (buttons.length === 0) return
    event.preventDefault()
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : Math.min(buttons.length - 1, Math.max(0, (at < 0 ? 0 : at) + step))
    buttons[next]?.focus()
  }
  if (items.length === 0 && hideGalleryLink === true) return null
  if (items.length === 0) return null

  return (
    <nav className="svs-rail" aria-label={ts('recentAria')} data-rail="">
      <h2 className="svs-rail-h">{ts('recent')}</h2>
      <div ref={list} className="svs-rail-list" role="list" onKeyDown={onKey}>
        {items.map((asset) => {
          const isSel = asset.id === selected
          const what = ts(asset.kind === 'video' ? 'railVideo' : 'railImage')
          return (
            <div key={asset.id} role="listitem" className="svs-rail-li">
            <button
              type="button" data-rail-item="" data-asset-id={asset.id} className={`svs-rail-i${isSel ? ' is-selected' : ''}`} aria-current={isSel ? 'true' : undefined}
              aria-label={ts('railItem', { what, prompt: asset.prompt ?? asset.title ?? asset.id })} title={asset.prompt}
              draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG_MIME, asset.id); e.dataTransfer.effectAllowed = 'copy' }}
              onClick={() => { if (onPick === undefined) pickOnStage(mode, asset, items); else onPick(asset, items) }}
            >
              <img src={thumbUrl(asset.id, 128)} alt="" loading="lazy" decoding="async" draggable={false} />
              {asset.kind === 'video' && asset.durationMs !== undefined && <span className="svs-rail-b">{duration(asset.durationMs)}</span>}
            </button>
            </div>
          )
        })}
      </div>
      {hideGalleryLink !== true && (
        <button type="button" className="svs-rail-foot" data-rail-gallery="" onClick={() => { setGallery(kind === undefined ? ({ kind: undefined } as unknown as Partial<GalleryFilters>) : { kind }); setMode('gallery') }}>
          <span>{ts('allInGallery')}</span><IconArrowRight size={14} />
        </button>
      )}
    </nav>
  )
}

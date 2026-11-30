// The comparison stage of Enhance and Restyle: the source and the result in a CompareSlider (slider / side by side / single), zoom (fit, real
// size, wheel and pinch, drag to pan) for pictures, synchronised playback for videos, and the floating view bar (modes, zoom, download).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { CompareModeSwitch, CompareSlider, Menu, type CompareMode } from '../../kit/index.js'
import { fileUrl, posterUrl } from '../workbench/api.js'
import type { AssetRecord } from '../workbench/types.js'
import { clock } from '../stage/batch.js'
import { downloadAsset } from '../stage/actions.js'
import { tm } from './i18n.js'
import { IconDownload, IconPause, IconPlay, IconVolume, IconVolumeOff, IconZoom } from './icons.js'
import { SyncGroup, type SyncRole } from './sync.js'
import { compareSize, FIT, panBy, percentOf, transformOf, wheelFactor, zoomBy, zoomForPercent, zoomTo, ZOOM_PRESETS, distance, midpoint, type Point, type Size, type View } from './zoom.js'

export interface CompareStageProps {
  before: AssetRecord
  after: AssetRecord | undefined
  beforeLabel: string
  afterLabel: string
  /** Space the stage may fill. */
  box: Size
  defaultMode: CompareMode
  /** `icons`: the compare switch floats over the picture (Enhance); `text`: a labelled segmented control under it (Restyle). */
  switcher: 'icons' | 'text'
  /** A job is running on this source: shimmer and a pill over the source. */
  busy?: boolean
  /** Hide the zoom controls (videos). */
  zoomable?: boolean
  children?: ReactNode
}

const MODE_TEXT: Record<CompareMode, 'viewSide' | 'viewSlider' | 'viewResultOnly'> = { 'side-by-side': 'viewSide', slider: 'viewSlider', single: 'viewResultOnly' }
const MODE_ORDER: readonly CompareMode[] = ['side-by-side', 'slider', 'single']
const CAPTION = 28

export const dimensionsOf = (a: Pick<AssetRecord, 'width' | 'height'>): string | undefined => (a.width !== undefined && a.height !== undefined ? `${String(a.width)} × ${String(a.height)}` : undefined)

function useSyncGroup(key: string, durationMs: number | undefined): { group: SyncGroup; state: ReturnType<SyncGroup['snapshot']> } {
  const group = useMemo(() => new SyncGroup(), [])
  useEffect(() => { group.reset(); if (durationMs !== undefined) group.hint(durationMs / 1000) }, [group, key, durationMs])
  const state = useSyncExternalStore(group.subscribe, group.snapshot, group.snapshot)
  return { group, state }
}

function VideoMedia({ asset, role, group, style }: { asset: AssetRecord; role: SyncRole; group: SyncGroup; style?: React.CSSProperties }) {
  const [failed, setFailed] = useState(false)
  const ref = useCallback((el: HTMLVideoElement | null) => { group.attach(role, el) }, [group, role])
  return (
    <>
      <video ref={ref} className="svm-media svm-video" data-role={role} src={fileUrl(asset.id)} poster={posterUrl(asset.id)} preload="metadata" playsInline muted={role === 'before'} style={style}
        onClick={() => { group.toggle() }}
        onLoadedMetadata={(e) => { group.loaded(role, e.currentTarget) }}
        onTimeUpdate={(e) => { group.tick(role, e.currentTarget.currentTime) }}
        onEnded={() => { group.ended() }} onError={() => { setFailed(true) }} />
      {failed && <span className="svm-media-failed" role="alert">{tm('videoFailed')}</span>}
    </>
  )
}

export function Transport({ group, state }: { group: SyncGroup; state: ReturnType<SyncGroup['snapshot']> }) {
  const max = state.duration > 0 ? state.duration : 1
  return (
    <div className="svm-transport" role="group" aria-label={tm('transport')} data-transport="">
      <button type="button" className="svm-tp-btn" data-action="play" aria-label={state.playing ? tm('pause') : tm('play')} aria-pressed={state.playing} onClick={() => { group.toggle() }}>{state.playing ? <IconPause size={16} /> : <IconPlay size={16} />}</button>
      <span className="svm-tp-time">{clock(state.time)} / {clock(state.duration)}</span>
      <input type="range" className="svs-scrub svm-scrub" min={0} max={max} step={0.01} value={Math.min(state.time, max)} aria-label={tm('seek')} aria-valuetext={`${clock(state.time)} / ${clock(state.duration)}`}
        style={{ '--p': `${String(state.duration > 0 ? Math.min(100, (state.time / state.duration) * 100) : 0)}%` } as React.CSSProperties} onChange={(e) => { group.seek(Number(e.target.value)) }} />
      <button type="button" className="svm-tp-btn" aria-label={state.muted ? tm('unmute') : tm('mute')} aria-pressed={state.muted} onClick={() => { group.setMuted(!state.muted) }}>{state.muted ? <IconVolumeOff size={16} /> : <IconVolume size={16} />}</button>
    </div>
  )
}

export function CompareStage({ before, after, beforeLabel, afterLabel, box, defaultMode, switcher, busy = false, zoomable, children }: CompareStageProps) {
  const video = before.kind === 'video'
  const canZoom = zoomable ?? !video
  const [mode, setMode] = useState<CompareMode>(defaultMode)
  const [view, setView] = useState<View>(FIT)
  const { group, state } = useSyncGroup(`${before.id}|${after?.id ?? ''}`, Math.max(before.durationMs ?? 0, after?.durationMs ?? 0) || undefined)
  const wrap = useRef<HTMLDivElement>(null)
  const ar = before.width !== undefined && before.height !== undefined && before.height > 0 ? before.width / before.height : 16 / 9
  const layout = after === undefined ? compareSize('slider', box, ar) : compareSize(mode, box, ar, { captionHeight: CAPTION })
  const frame: Size = after !== undefined && mode === 'side-by-side' ? layout.pane : { width: layout.width, height: layout.height }
  const frameRef = useRef(frame); frameRef.current = frame
  const viewRef = useRef(view); viewRef.current = view
  const naturalW = (after ?? before).width ?? frame.width

  useEffect(() => { setView(FIT) }, [before.id, after?.id, mode])

  // Wheel / pinch (ctrl+wheel) zoom, non-passive so the page does not scroll.
  useEffect(() => {
    const el = wrap.current
    if (el === null || !canZoom || after === undefined) return
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault()
      const rect = el.getBoundingClientRect()
      const anchor: Point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      setView((v) => zoomBy(v, wheelFactor(event.deltaY, event.ctrlKey, event.deltaMode), anchor, frameRef.current))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => { el.removeEventListener('wheel', onWheel) }
  }, [canZoom, after])

  // Pan (one pointer) and pinch (two) when zoomed: captured before the compare slider sees the press so the divider does not jump.
  const pointers = useRef(new Map<number, Point>())
  const pinch = useRef<{ dist: number; zoom: number } | undefined>(undefined)
  const onPointerDownCapture = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!canZoom || after === undefined) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const target = event.target as HTMLElement
    const control = target.closest('.dk-compare__divider, .dk-compare__modes, .dk-compare__toggle, .svm-viewbar, button') !== null
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [Point, Point]
      pinch.current = { dist: distance(a, b), zoom: viewRef.current.zoom }
      event.stopPropagation()
    } else if (viewRef.current.zoom > 1 && !control) {
      event.stopPropagation()
      wrap.current?.setAttribute('data-panning', 'true')
    }
  }
  const onPointerMoveCapture = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const last = pointers.current.get(event.pointerId)
    if (last === undefined) return
    const now: Point = { x: event.clientX, y: event.clientY }
    pointers.current.set(event.pointerId, now)
    if (pointers.current.size === 2 && pinch.current !== undefined) {
      const [a, b] = [...pointers.current.values()] as [Point, Point]
      const rect = wrap.current?.getBoundingClientRect()
      const mid = midpoint(a, b)
      const anchor = { x: mid.x - (rect?.left ?? 0), y: mid.y - (rect?.top ?? 0) }
      const start = pinch.current
      setView((v) => zoomTo(v, start.zoom * (distance(a, b) / Math.max(1, start.dist)), anchor, frameRef.current))
    } else if (wrap.current?.getAttribute('data-panning') === 'true') {
      setView((v) => panBy(v, now.x - last.x, now.y - last.y, frameRef.current))
    }
  }
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>): void => {
    pointers.current.delete(event.pointerId)
    if (pointers.current.size < 2) pinch.current = undefined
    if (pointers.current.size === 0) wrap.current?.removeAttribute('data-panning')
  }

  const style = { transform: transformOf(view) } as const
  const media = (asset: AssetRecord, role: SyncRole): ReactNode => (asset.kind === 'video'
    ? <VideoMedia asset={asset} role={role} group={group} />
    : <img className="svm-media" src={fileUrl(asset.id)} alt={role === 'before' ? beforeLabel : afterLabel} draggable={false} style={style} />)

  const zoomPercent = percentOf(view.zoom, naturalW, frame.width)
  const zoomItems = [{ id: 'fit', label: tm('zoomFit') }, ...ZOOM_PRESETS.map((p) => ({ id: String(p), label: tm('zoomPercent', { n: p }) }))]
  const pickZoom = (id: string): void => {
    const center: Point = { x: frame.width / 2, y: frame.height / 2 }
    setView((v) => (id === 'fit' ? FIT : zoomTo(v, zoomForPercent(Number(id), naturalW, frame.width), center, frame)))
  }

  let body: ReactNode
  if (after === undefined) {
    body = (
      <div className="svm-solo" style={{ width: frame.width, height: frame.height }} data-busy={busy ? 'true' : undefined}>
        {media(before, 'before')}
        <span className="svm-solo-tag">{beforeLabel}</span>
        {busy && <><span className="svs-shimmer" aria-hidden="true" /><span className="svs-gen-pill">{tm('generating')}</span></>}
      </div>
    )
  } else {
    body = (
      <CompareSlider before={media(before, 'before')} after={media(after, 'after')} beforeLabel={beforeLabel} afterLabel={afterLabel} mode={mode} onModeChange={setMode} modeSwitch={false}
        aspectRatio={ar} label={tm('compareAria')} modeLabels={{ slider: tm('viewSlider'), 'side-by-side': tm('viewSide'), single: tm('viewSingle') }}
        defaultSide="after" style={mode === 'side-by-side' ? { width: layout.width } : { width: layout.width, height: layout.height }} />
    )
  }

  return (
    <div className="svm-compare" data-svm-compare={mode} data-kind={video ? 'video' : 'image'}>
      <div ref={wrap} className="svm-compare-in" onPointerDownCapture={onPointerDownCapture} onPointerMoveCapture={onPointerMoveCapture} onPointerUpCapture={onPointerEnd} onPointerCancelCapture={onPointerEnd}
        data-zoomed={view.zoom > 1 ? 'true' : undefined} style={{ width: after === undefined ? frame.width : layout.width }}>
        {body}
        {after !== undefined && switcher === 'icons' && (
          <div className="svm-viewbar" data-viewbar="">
            <CompareModeSwitch mode={mode} onChange={setMode} labels={{ slider: tm('viewSlider'), 'side-by-side': tm('viewSide'), single: tm('viewSingle') }} className="svm-viewswitch" />
            {canZoom && (
              <Menu label={tm('zoomMenu')} items={zoomItems} onSelect={pickZoom} side="top" align="end">
                <button type="button" className="svm-zoomchip" data-zoom="" aria-label={`${tm('zoom')} ${tm('zoomPercent', { n: zoomPercent })}`} title={tm('zoomHint')}><IconZoom size={14} /><span>{tm('zoomPercent', { n: zoomPercent })}</span></button>
              </Menu>
            )}
            <button type="button" className="svm-roundbtn" data-action="download-result" aria-label={tm('download')} title={tm('download')} onClick={() => { downloadAsset(after) }}><IconDownload size={15} /></button>
          </div>
        )}
      </div>
      {video && <Transport group={group} state={state} />}
      {after !== undefined && switcher === 'text' && (
        <div className="svm-seg" role="group" aria-label={tm('viewGroup')} data-seg="">
          {MODE_ORDER.map((m) => <button key={m} type="button" className="svm-seg-b" data-mode={m} aria-pressed={mode === m} onClick={() => { setMode(m) }}>{tm(MODE_TEXT[m])}</button>)}
        </div>
      )}
      {children}
    </div>
  )
}

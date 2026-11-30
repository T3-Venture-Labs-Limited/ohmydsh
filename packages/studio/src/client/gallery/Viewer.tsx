// The large viewer: an image with wheel / double-click / button zoom and drag-to-pan (thumbnail shows instantly, the full file swaps in),
// or a video player. Keys: + / - zoom, 0 fits. Navigation arrows live in DetailView.
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactElement } from 'react'
import { IconButton } from '../../kit/index.js'
import type { AssetRecord } from '../workbench/types.js'
import { fileUrl, posterUrl, thumbUrl } from '../workbench/api.js'
import { gt } from './i18n.js'
import { IconFit, IconZoomIn, IconZoomOut } from './icons.js'
import { FIT, MAX_SCALE, clampScale, panBy, zoomAt, type View } from './zoom.js'

export function Viewer({ asset }: { asset: AssetRecord }): ReactElement {
  const box = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const [view, setView] = useState<View>(FIT)
  const [fullLoaded, setFullLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const drag = useRef<{ x: number; y: number; moved: boolean } | undefined>(undefined)
  const video = asset.kind === 'video'

  useEffect(() => { setView(FIT); setFullLoaded(false); setFailed(false) }, [asset.id])

  const sizes = useCallback((): { box: { w: number; h: number }; content: { w: number; h: number } } => ({
    box: { w: box.current?.clientWidth ?? 0, h: box.current?.clientHeight ?? 0 },
    content: { w: img.current?.offsetWidth ?? 0, h: img.current?.offsetHeight ?? 0 },
  }), [])
  const zoomBy = (factor: number, px = 0, py = 0): void => { const s = sizes(); setView((v) => zoomAt(v, factor, px, py, s.box, s.content)) }
  const centreOffset = (clientX: number, clientY: number): { x: number; y: number } => {
    const rect = box.current?.getBoundingClientRect()
    return rect === undefined ? { x: 0, y: 0 } : { x: clientX - (rect.left + rect.width / 2), y: clientY - (rect.top + rect.height / 2) }
  }

  // Native non-passive listener: React's onWheel is passive and could not stop the page from scrolling.
  const stage = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = stage.current
    if (el === null) return
    const onWheel = (event: globalThis.WheelEvent): void => {
      event.preventDefault()
      const p = centreOffset(event.clientX, event.clientY)
      zoomBy(Math.exp(-event.deltaY * 0.0018), p.x, p.y)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => { el.removeEventListener('wheel', onWheel) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, failed, asset.id])
  const onPointerDown = (event: PointerEvent): void => {
    if (view.scale <= 1 || event.button !== 0) return
    drag.current = { x: event.clientX, y: event.clientY, moved: false }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent): void => {
    const d = drag.current
    if (d === undefined) return
    const dx = event.clientX - d.x; const dy = event.clientY - d.y
    d.x = event.clientX; d.y = event.clientY; d.moved = true
    const s = sizes()
    setView((v) => panBy(v, dx, dy, s.box, s.content))
  }
  const onPointerUp = (event: PointerEvent): void => { drag.current = undefined; event.currentTarget.releasePointerCapture?.(event.pointerId) }
  const onDoubleClick = (event: React.MouseEvent): void => {
    if (video) return
    const p = centreOffset(event.clientX, event.clientY)
    if (view.scale > 1) setView(FIT); else zoomBy(2.5, p.x, p.y)
  }

  useEffect(() => {
    if (video) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === '+' || event.key === '=') zoomBy(1.4)
      else if (event.key === '-' || event.key === '_') zoomBy(1 / 1.4)
      else if (event.key === '0') setView(FIT)
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video])

  const percent = Math.round(view.scale * 100)
  return (
    <div className="svgal-viewer" ref={box} data-gallery-viewer="" role="group" aria-label={gt('viewerLabel')}>
      {video ? (
        failed
          ? <p className="svgal-muted svgal-viewer-msg">{gt('videoUnavailable')}</p>
          : <video key={asset.id} className="svgal-main" src={fileUrl(asset.id)} poster={asset.posterSha === undefined ? undefined : posterUrl(asset.id)} controls loop playsInline preload="metadata" onError={() => { setFailed(true) }} />
      ) : failed ? <p className="svgal-muted svgal-viewer-msg">{gt('imageUnavailable')}</p> : (
        <div
          ref={stage}
          className="svgal-stage"
          data-zoomed={view.scale > 1 ? '' : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={onDoubleClick}
        >
          <div className="svgal-zoom" style={{ transform: `translate(${String(view.x)}px, ${String(view.y)}px) scale(${String(view.scale)})` }}>
            <img className="svgal-main svgal-main--thumb" src={thumbUrl(asset.id, 960)} alt="" draggable={false} aria-hidden="true" />
            <img ref={img} key={asset.id} className="svgal-main svgal-main--full" data-loaded={fullLoaded ? '' : undefined} src={fileUrl(asset.id)} alt={asset.title ?? asset.prompt ?? asset.id} draggable={false} onLoad={() => { setFullLoaded(true) }} onError={() => { setFailed(true) }} />
          </div>
        </div>
      )}
      {!video && !failed && (
        <div className="svgal-zoombar" role="group" aria-label={gt('zoomLevel', { percent })}>
          <IconButton label={gt('zoomOut')} icon={<IconZoomOut size={15} />} onClick={() => { zoomBy(1 / 1.4) }} disabled={view.scale <= 1} className="svgal-vbtn" />
          <span className="svgal-zoomv" aria-live="polite">{percent}%</span>
          <IconButton label={gt('zoomIn')} icon={<IconZoomIn size={15} />} onClick={() => { zoomBy(1.4) }} disabled={clampScale(view.scale * 1.4) === view.scale && view.scale >= MAX_SCALE} className="svgal-vbtn" />
          <IconButton label={gt('zoomFit')} icon={<IconFit size={15} />} onClick={() => { setView(FIT) }} disabled={view.scale === 1} className="svgal-vbtn" />
        </div>
      )}
    </div>
  )
}

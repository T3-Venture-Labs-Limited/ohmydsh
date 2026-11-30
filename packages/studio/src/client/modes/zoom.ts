// Zoom and pan math of the Enhance / Restyle compare stage. Pure functions so the maths is testable without a DOM.
//
// A view is the transform of the media inside its frame (the frame is the stage fitted to the media's aspect ratio):
//   `translate(x px, y px) scale(zoom)` with the transform origin at the frame's top-left corner.
// `zoom` 1 is "fit" (the whole picture in the frame); larger zooms magnify. Pan is clamped so the picture always covers the frame.

export interface View { zoom: number; x: number; y: number }
export interface Size { width: number; height: number }
export interface Point { x: number; y: number }

export const ZOOM_MIN = 1
export const ZOOM_MAX = 16
export const FIT: View = { zoom: 1, x: 0, y: 0 }
/** Zoom presets of the menu, as a percentage of the media's real pixels (plus "Fit"). */
export const ZOOM_PRESETS: readonly number[] = [50, 100, 200, 400]

export const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n))
export const clampZoom = (zoom: number): number => (Number.isFinite(zoom) ? clamp(zoom, ZOOM_MIN, ZOOM_MAX) : ZOOM_MIN)

/** Keep the magnified picture covering the whole frame (no empty margins). At zoom 1 the only valid pan is 0. */
export function clampPan(view: View, frame: Size): View {
  const minX = frame.width - frame.width * view.zoom
  const minY = frame.height - frame.height * view.zoom
  return { zoom: view.zoom, x: clamp(view.x, Math.min(0, minX), 0), y: clamp(view.y, Math.min(0, minY), 0) }
}

/** Change the zoom to `target` keeping the picture point under `anchor` (frame coordinates) where it is. */
export function zoomTo(view: View, target: number, anchor: Point, frame: Size): View {
  const zoom = clampZoom(target)
  if (zoom === view.zoom) return view
  const ratio = zoom / view.zoom
  if (zoom === ZOOM_MIN) return FIT
  return clampPan({ zoom, x: anchor.x - (anchor.x - view.x) * ratio, y: anchor.y - (anchor.y - view.y) * ratio }, frame)
}

/** Multiply the zoom by `factor` around `anchor`. */
export const zoomBy = (view: View, factor: number, anchor: Point, frame: Size): View => zoomTo(view, view.zoom * factor, anchor, frame)

/** Zoom factor of a wheel event: a pinch gesture (ctrlKey) is finer than a plain wheel notch. Positive deltaY zooms out. */
export function wheelFactor(deltaY: number, ctrl: boolean, mode: number = 0): number {
  const unit = mode === 1 ? 16 : mode === 2 ? 100 : 1 // DOM_DELTA_LINE / DOM_DELTA_PAGE
  return Math.exp(-deltaY * unit * (ctrl ? 0.01 : 0.0018))
}

export function panBy(view: View, dx: number, dy: number, frame: Size): View {
  if (view.zoom <= ZOOM_MIN) return view
  return clampPan({ zoom: view.zoom, x: view.x + dx, y: view.y + dy }, frame)
}

/** The zoom at which one media pixel is one screen pixel, when the fitted media is `displayed` px wide and `natural` px in reality. */
export const zoomForActualSize = (natural: number, displayed: number): number => (natural > 0 && displayed > 0 ? clampZoom(natural / displayed) : ZOOM_MIN)

/** "Percent of real size" shown on the zoom chip. */
export const percentOf = (zoom: number, natural: number, displayed: number): number => (natural > 0 ? Math.round((zoom * displayed * 100) / natural) : Math.round(zoom * 100))

/** Zoom that shows `percent` of real size. */
export const zoomForPercent = (percent: number, natural: number, displayed: number): number => (displayed > 0 && natural > 0 ? clampZoom((percent / 100) * (natural / displayed)) : ZOOM_MIN)

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)
export const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** CSS transform of a view. */
export const transformOf = (view: View): string => (view.zoom === 1 && view.x === 0 && view.y === 0 ? 'none' : `translate(${String(view.x)}px, ${String(view.y)}px) scale(${String(view.zoom)})`)

/** Largest size of a media with aspect `ar` (w/h) that fits in `box`. */
export function fitInside(box: Size, ar: number): Size {
  if (!(ar > 0) || box.width <= 0 || box.height <= 0) return { width: Math.max(0, box.width), height: Math.max(0, box.height) }
  const width = Math.min(box.width, box.height * ar)
  return { width: Math.floor(width), height: Math.floor(width / ar) }
}

/**
 * Size of the compare frame group for a view mode: `slider` and `single` are one frame; `side-by-side` is two frames (+ gap) whose
 * height must also fit `captionHeight` of caption under them.
 */
export function compareSize(mode: 'slider' | 'side-by-side' | 'single', box: Size, ar: number, options: { gap?: number; captionHeight?: number } = {}): { width: number; height: number; pane: Size } {
  const gap = options.gap ?? 12
  if (mode !== 'side-by-side') { const fit = fitInside(box, ar); return { ...fit, pane: fit } }
  const pane = fitInside({ width: Math.floor((box.width - gap) / 2), height: box.height - (options.captionHeight ?? 24) }, ar)
  return { width: pane.width * 2 + gap, height: pane.height + (options.captionHeight ?? 24), pane }
}

// Pure zoom/pan math of the image viewer. The view is `translate(x, y) scale(scale)` around the centre of the box.
export interface View { scale: number; x: number; y: number }
export const MIN_SCALE = 1
export const MAX_SCALE = 8
export const FIT: View = { scale: 1, x: 0, y: 0 }

export const clampScale = (s: number): number => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s))

/** Keep the image covering the box on each axis it overflows; a smaller-than-box axis stays centred. */
export function clampPan(view: View, box: { w: number; h: number }, content: { w: number; h: number }): View {
  const limit = (boxSize: number, contentSize: number): number => Math.max(0, (contentSize * view.scale - boxSize) / 2)
  const lx = limit(box.w, content.w); const ly = limit(box.h, content.h)
  return { scale: view.scale, x: Math.min(lx, Math.max(-lx, view.x)), y: Math.min(ly, Math.max(-ly, view.y)) }
}

/** Zoom by `factor` keeping the point under the cursor (`px`, `py` relative to the box centre) where it is. Back at 1× it recentres. */
export function zoomAt(view: View, factor: number, px: number, py: number, box: { w: number; h: number }, content: { w: number; h: number }): View {
  const scale = clampScale(view.scale * factor)
  if (scale === view.scale) return view
  if (scale <= MIN_SCALE) return FIT
  const ratio = scale / view.scale
  return clampPan({ scale, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio }, box, content)
}

export const panBy = (view: View, dx: number, dy: number, box: { w: number; h: number }, content: { w: number; h: number }): View =>
  (view.scale <= MIN_SCALE ? view : clampPan({ ...view, x: view.x + dx, y: view.y + dy }, box, content))

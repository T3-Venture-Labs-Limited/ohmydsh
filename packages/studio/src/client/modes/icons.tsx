// Lucide icons (ISC, https://lucide.dev) the mode views need beyond the page's and the stage's sets; stroke 1.75 like the design.
import type { ReactElement } from 'react'
export { IconImage, IconVideo, IconEdit, IconEnhance, IconRestyle, IconGallery, IconClose, IconCheck, IconRetry, IconSpinner, IconArrowRight, IconAlert } from '../page/icons.js'
export { IconDownload, IconTrash, IconPlay, IconPause, IconVolume, IconVolumeOff, IconCopy, IconUpscale, IconExtend, IconOpen, IconChevronLeft, IconChevronRight } from '../stage/icons.js'

interface P { size?: number; className?: string }
type Node = readonly [string, Record<string, string>]
function svg(nodes: readonly Node[], { size = 16, className }: P): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      {nodes.map(([tag, a], i) => (tag === 'path' ? <path key={i} {...a} /> : tag === 'circle' ? <circle key={i} {...a} /> : tag === 'rect' ? <rect key={i} {...a} /> : tag === 'line' ? <line key={i} {...a} /> : <polyline key={i} {...a} />))}
    </svg>
  )
}
const n = (...nodes: Node[]): readonly Node[] => nodes

const Brush = n(['path', { d: 'm9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08' }], ['path', { d: 'M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z' }])
export const IconBrush = (p: P): ReactElement => svg(Brush, p)
const Eraser = n(['path', { d: 'm7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21' }], ['path', { d: 'M22 21H7' }], ['path', { d: 'm5 11 9 9' }])
export const IconEraser = (p: P): ReactElement => svg(Eraser, p)
const Expand = n(['path', { d: 'm21 21-6-6m6 6v-4.8m0 4.8h-4.8' }], ['path', { d: 'M3 16.2V21m0 0h4.8M3 21l6-6' }], ['path', { d: 'M21 7.8V3m0 0h-4.8M21 3l-6 6' }], ['path', { d: 'M3 7.8V3m0 0h4.8M3 3l6 6' }])
export const IconExpand = (p: P): ReactElement => svg(Expand, p)
const Undo = n(['path', { d: 'M9 14 4 9l5-5' }], ['path', { d: 'M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11' }])
export const IconUndo = (p: P): ReactElement => svg(Undo, p)
const Redo = n(['path', { d: 'm15 14 5-5-5-5' }], ['path', { d: 'M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13' }])
export const IconRedo = (p: P): ReactElement => svg(Redo, p)
const Eye = n(['path', { d: 'M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0' }], ['circle', { cx: '12', cy: '12', r: '3' }])
export const IconEye = (p: P): ReactElement => svg(Eye, p)
const EyeOff = n(['path', { d: 'M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49' }], ['path', { d: 'M14.084 14.158a3 3 0 0 1-4.242-4.242' }], ['path', { d: 'M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143' }], ['path', { d: 'm2 2 20 20' }])
export const IconEyeOff = (p: P): ReactElement => svg(EyeOff, p)
const Layers = n(['path', { d: 'M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z' }], ['path', { d: 'M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.66 0l8.58-3.9A1 1 0 0 0 22 12' }], ['path', { d: 'M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.66 0l8.58-3.9A1 1 0 0 0 22 17' }])
export const IconLayers = (p: P): ReactElement => svg(Layers, p)
const Circle = n(['circle', { cx: '12', cy: '12', r: '10' }])
export const IconCircle = (p: P): ReactElement => svg(Circle, p)
const Upload = n(['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['polyline', { points: '17 8 12 3 7 8' }], ['line', { x1: '12', x2: '12', y1: '3', y2: '15' }])
export const IconUpload = (p: P): ReactElement => svg(Upload, p)
const ZoomIn = n(['circle', { cx: '11', cy: '11', r: '8' }], ['path', { d: 'm21 21-4.3-4.3' }], ['path', { d: 'M11 8v6' }], ['path', { d: 'M8 11h6' }])
export const IconZoom = (p: P): ReactElement => svg(ZoomIn, p)
const Split = n(['rect', { width: '18', height: '18', x: '3', y: '3', rx: '2' }], ['path', { d: 'M12 3v18' }])
export const IconSplitView = (p: P): ReactElement => svg(Split, p)
const Ratio = n(['rect', { width: '18', height: '18', x: '3', y: '3', rx: '2' }])
export const IconFrame = (p: P): ReactElement => svg(Ratio, p)
const ImagePlus = n(['path', { d: 'M16 5h6' }], ['path', { d: 'M19 2v6' }], ['path', { d: 'M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5' }], ['path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' }], ['circle', { cx: '9', cy: '9', r: '2' }])
export const IconDropImage = (p: P): ReactElement => svg(ImagePlus, p)

// Lucide icons (ISC, https://lucide.dev) used by the stage, as plain SVG nodes (stroke 1.75 like the design).
// The shared page icons (image, video, edit, enhance, retry, spinner, close, ...) come from ../page/icons.tsx.
import type { ReactElement } from 'react'

interface P { size?: number; className?: string; filled?: boolean }
type Node = readonly [string, Record<string, string>]
function svg(nodes: readonly Node[], { size = 16, className, filled = false }: P): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      {nodes.map(([tag, attrs], i) => (tag === 'path' ? <path key={i} {...attrs} /> : tag === 'circle' ? <circle key={i} {...attrs} /> : tag === 'rect' ? <rect key={i} {...attrs} /> : tag === 'line' ? <line key={i} {...attrs} /> : <polyline key={i} {...attrs} />))}
    </svg>
  )
}
const n = (...nodes: Node[]): readonly Node[] => nodes

const Heart = n(['path', { d: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z' }])
export const IconHeart = (p: P): ReactElement => svg(Heart, p)
const More = n(['circle', { cx: '12', cy: '12', r: '1' }], ['circle', { cx: '19', cy: '12', r: '1' }], ['circle', { cx: '5', cy: '12', r: '1' }])
export const IconMore = (p: P): ReactElement => svg(More, p)
const Download = n(['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['polyline', { points: '7 10 12 15 17 10' }], ['line', { x1: '12', x2: '12', y1: '15', y2: '3' }])
export const IconDownload = (p: P): ReactElement => svg(Download, p)
const Copy = n(['rect', { width: '14', height: '14', x: '8', y: '8', rx: '2', ry: '2' }], ['path', { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' }])
export const IconCopy = (p: P): ReactElement => svg(Copy, p)
const Trash = n(['path', { d: 'M3 6h18' }], ['path', { d: 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' }], ['path', { d: 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' }], ['line', { x1: '10', x2: '10', y1: '11', y2: '17' }], ['line', { x1: '14', x2: '14', y1: '11', y2: '17' }])
export const IconTrash = (p: P): ReactElement => svg(Trash, p)
const Play = n(['path', { d: 'M6 3l14 9-14 9z' }])
export const IconPlay = (p: P): ReactElement => svg(Play, { ...p, filled: true })
const Pause = n(['rect', { x: '14', y: '4', width: '4', height: '16', rx: '1' }], ['rect', { x: '6', y: '4', width: '4', height: '16', rx: '1' }])
export const IconPause = (p: P): ReactElement => svg(Pause, { ...p, filled: true })
const Volume = n(['path', { d: 'M11 5 6 9H2v6h4l5 4z' }], ['path', { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' }], ['path', { d: 'M19.07 4.93a10 10 0 0 1 0 14.14' }])
export const IconVolume = (p: P): ReactElement => svg(Volume, p)
const VolumeOff = n(['path', { d: 'M11 5 6 9H2v6h4l5 4z' }], ['line', { x1: '22', x2: '16', y1: '9', y2: '15' }], ['line', { x1: '16', x2: '22', y1: '9', y2: '15' }])
export const IconVolumeOff = (p: P): ReactElement => svg(VolumeOff, p)
const Maximize = n(['path', { d: 'M8 3H5a2 2 0 0 0-2 2v3' }], ['path', { d: 'M21 8V5a2 2 0 0 0-2-2h-3' }], ['path', { d: 'M3 16v3a2 2 0 0 0 2 2h3' }], ['path', { d: 'M16 21h3a2 2 0 0 0 2-2v-3' }])
export const IconMaximize = (p: P): ReactElement => svg(Maximize, p)
const Stop = n(['rect', { x: '6', y: '6', width: '12', height: '12', rx: '2' }])
export const IconStop = (p: P): ReactElement => svg(Stop, { ...p, filled: true })
const Shuffle = n(['path', { d: 'M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22' }], ['path', { d: 'm18 2 4 4-4 4' }], ['path', { d: 'M2 6h1.9c1.5 0 2.9.9 3.6 2.2' }], ['path', { d: 'M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8' }], ['path', { d: 'm18 14 4 4-4 4' }])
export const IconVariations = (p: P): ReactElement => svg(Shuffle, p)
const Forward = n(['path', { d: 'M13 19 22 12 13 5z' }], ['path', { d: 'M2 19 11 12 2 5z' }])
export const IconExtend = (p: P): ReactElement => svg(Forward, p)
const Upscale = n(['path', { d: 'M15 3h6v6' }], ['path', { d: 'm21 3-7 7' }], ['path', { d: 'm3 21 7-7' }], ['path', { d: 'M9 21H3v-6' }])
export const IconUpscale = (p: P): ReactElement => svg(Upscale, p)
const External = n(['path', { d: 'M15 3h6v6' }], ['path', { d: 'M10 14 21 3' }], ['path', { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }])
export const IconOpen = (p: P): ReactElement => svg(External, p)
const ImagePlus = n(['path', { d: 'M16 5h6' }], ['path', { d: 'M19 2v6' }], ['path', { d: 'M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5' }], ['path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' }], ['circle', { cx: '9', cy: '9', r: '2' }])
export const IconImagePlus = (p: P): ReactElement => svg(ImagePlus, p)
const ChevronLeft = n(['path', { d: 'm15 18-6-6 6-6' }])
export const IconChevronLeft = (p: P): ReactElement => svg(ChevronLeft, p)
const ChevronRight = n(['path', { d: 'm9 18 6-6-6-6' }])
export const IconChevronRight = (p: P): ReactElement => svg(ChevronRight, p)
const ArrowUp = n(['path', { d: 'm5 12 7-7 7 7' }], ['path', { d: 'M12 19V5' }])
export const IconArrowUp = (p: P): ReactElement => svg(ArrowUp, p)

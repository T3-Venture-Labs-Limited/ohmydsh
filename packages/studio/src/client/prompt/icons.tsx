// Lucide icons (ISC, https://lucide.dev) the prompt box needs beyond the page's set; stroke 1.75 like the design.
import type { ReactElement } from 'react'
export { IconImage, IconVideo, IconEdit, IconEnhance, IconRestyle, IconGallery, IconSettings, IconClose, IconCheck, IconPlus, IconChevron } from '../page/icons.js'

interface P { size?: number; className?: string }
type Node = readonly [string, Record<string, string>]
function svg(nodes: readonly Node[], { size = 16, className }: P, extra: { strokeWidth?: number } = {}): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={extra.strokeWidth ?? 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      {nodes.map(([tag, a], i) => (tag === 'path' ? <path key={i} {...a} /> : tag === 'circle' ? <circle key={i} {...a} /> : tag === 'rect' ? <rect key={i} {...a} /> : tag === 'line' ? <line key={i} {...a} /> : tag === 'polygon' ? <polygon key={i} {...a} /> : <polyline key={i} {...a} />))}
    </svg>
  )
}
const ArrowUp: readonly Node[] = [['path', { d: 'm5 12 7-7 7 7' }], ['path', { d: 'M12 19V5' }]]
export const IconSend = (p: P): ReactElement => svg(ArrowUp, p, { strokeWidth: 2.2 })
const Loader: readonly Node[] = [['path', { d: 'M21 12a9 9 0 1 1-6.219-8.56' }]]
export const IconSpinner = (p: P): ReactElement => svg(Loader, { ...p, className: `svp-spin ${p.className ?? ''}` })
const Timer: readonly Node[] = [['line', { x1: '10', x2: '14', y1: '2', y2: '2' }], ['line', { x1: '12', x2: '15', y1: '14', y2: '11' }], ['circle', { cx: '12', cy: '14', r: '8' }]]
export const IconTimer = (p: P): ReactElement => svg(Timer, p)
const Volume: readonly Node[] = [['polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }], ['path', { d: 'M15.54 8.46a5 5 0 0 1 0 7.07' }], ['path', { d: 'M19.07 4.93a10 10 0 0 1 0 14.14' }]]
export const IconAudio = (p: P): ReactElement => svg(Volume, p)
const ImagePlus: readonly Node[] = [['path', { d: 'M16 5h6' }], ['path', { d: 'M19 2v6' }], ['path', { d: 'M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5' }], ['path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' }], ['circle', { cx: '9', cy: '9', r: '2' }]]
export const IconImagePlus = (p: P): ReactElement => svg(ImagePlus, p)
const Gauge: readonly Node[] = [['path', { d: 'm12 14 4-4' }], ['path', { d: 'M3.34 19a10 10 0 1 1 17.32 0' }]]
export const IconGauge = (p: P): ReactElement => svg(Gauge, p)
const Move: readonly Node[] = [['path', { d: 'M12 2v20' }], ['path', { d: 'm15 19-3 3-3-3' }], ['path', { d: 'm19 9 3 3-3 3' }], ['path', { d: 'M2 12h20' }], ['path', { d: 'm5 9-3 3 3 3' }], ['path', { d: 'm9 5 3-3 3 3' }]]
export const IconMove = (p: P): ReactElement => svg(Move, p)
const Upload: readonly Node[] = [['path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }], ['polyline', { points: '17 8 12 3 7 8' }], ['line', { x1: '12', x2: '12', y1: '3', y2: '15' }]]
export const IconUpload = (p: P): ReactElement => svg(Upload, p)
const Clipboard: readonly Node[] = [['rect', { width: '8', height: '4', x: '8', y: '2', rx: '1', ry: '1' }], ['path', { d: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2' }]]
export const IconClipboard = (p: P): ReactElement => svg(Clipboard, p)
const Swatch: readonly Node[] = [['path', { d: 'M11 17a4 4 0 0 1-8 0V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2z' }], ['path', { d: 'M16.7 13H19a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H7' }], ['path', { d: 'M 7 17h.01' }], ['path', { d: 'm11 8 2.3-2.3a2.4 2.4 0 0 1 3.404.004L18.6 7.6a2.4 2.4 0 0 1 .026 3.434L9.9 19.8' }]]
export const IconStyle = (p: P): ReactElement => svg(Swatch, p)
const Frame: readonly Node[] = [['rect', { width: '18', height: '12', x: '3', y: '6', rx: '2' }]]
export const IconAspect = (p: P): ReactElement => svg(Frame, p)

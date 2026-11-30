// Lucide icons (ISC, https://lucide.dev) the Gallery needs beyond page/icons.tsx: stroke 1.75 like the design.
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
const n = (tag: string, attrs: Record<string, string>): Node => [tag, attrs]

export const IconHeart = (p: P): ReactElement => svg([n('path', { d: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z' })], p)
export const IconDownload = (p: P): ReactElement => svg([n('path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }), n('polyline', { points: '7 10 12 15 17 10' }), n('line', { x1: '12', x2: '12', y1: '15', y2: '3' })], p)
export const IconSearch = (p: P): ReactElement => svg([n('circle', { cx: '11', cy: '11', r: '8' }), n('path', { d: 'm21 21-4.3-4.3' })], p)
export const IconPlay = (p: P): ReactElement => svg([n('polygon', { points: '6 3 20 12 6 21 6 3' })], { ...p, filled: true })
export const IconCopy = (p: P): ReactElement => svg([n('rect', { width: '14', height: '14', x: '8', y: '8', rx: '2', ry: '2' }), n('path', { d: 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2' })], p)
export const IconTrash = (p: P): ReactElement => svg([n('path', { d: 'M3 6h18' }), n('path', { d: 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6' }), n('path', { d: 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2' })], p)
export const IconChevronLeft = (p: P): ReactElement => svg([n('path', { d: 'm15 18-6-6 6-6' })], p)
export const IconChevronRight = (p: P): ReactElement => svg([n('path', { d: 'm9 18 6-6-6-6' })], p)
export const IconArrowLeft = (p: P): ReactElement => svg([n('path', { d: 'm12 19-7-7 7-7' }), n('path', { d: 'M19 12H5' })], p)
export const IconEllipsis = (p: P): ReactElement => svg([n('circle', { cx: '12', cy: '12', r: '1' }), n('circle', { cx: '19', cy: '12', r: '1' }), n('circle', { cx: '5', cy: '12', r: '1' })], p)
export const IconSort = (p: P): ReactElement => svg([n('path', { d: 'm3 16 4 4 4-4' }), n('path', { d: 'M7 20V4' }), n('path', { d: 'M11 4h4' }), n('path', { d: 'M11 8h7' }), n('path', { d: 'M11 12h10' })], p)
export const IconGridSmall = (p: P): ReactElement => svg([n('rect', { width: '7', height: '7', x: '3', y: '3', rx: '1' }), n('rect', { width: '7', height: '7', x: '14', y: '3', rx: '1' }), n('rect', { width: '7', height: '7', x: '14', y: '14', rx: '1' }), n('rect', { width: '7', height: '7', x: '3', y: '14', rx: '1' })], p)
export const IconSquare = (p: P): ReactElement => svg([n('rect', { width: '18', height: '18', x: '3', y: '3', rx: '2' })], p)
export const IconFolder = (p: P): ReactElement => svg([n('path', { d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' })], p)
export const IconFolderPlus = (p: P): ReactElement => svg([n('path', { d: 'M12 10v6' }), n('path', { d: 'M9 13h6' }), n('path', { d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' })], p)
export const IconExternal = (p: P): ReactElement => svg([n('path', { d: 'M7 7h10v10' }), n('path', { d: 'M7 17 17 7' })], p)
export const IconLayers = (p: P): ReactElement => svg([n('path', { d: 'm12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z' }), n('path', { d: 'm22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65' }), n('path', { d: 'm22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65' })], p)
export const IconTag = (p: P): ReactElement => svg([n('path', { d: 'M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z' }), n('circle', { cx: '7.5', cy: '7.5', r: '.5', fill: 'currentColor' })], p)
export const IconUpload = (p: P): ReactElement => svg([n('path', { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }), n('path', { d: 'm17 8-5-5-5 5' }), n('path', { d: 'M12 3v12' })], p)
export const IconZoomIn = (p: P): ReactElement => svg([n('circle', { cx: '11', cy: '11', r: '8' }), n('line', { x1: '21', x2: '16.65', y1: '21', y2: '16.65' }), n('line', { x1: '11', x2: '11', y1: '8', y2: '14' }), n('line', { x1: '8', x2: '14', y1: '11', y2: '11' })], p)
export const IconZoomOut = (p: P): ReactElement => svg([n('circle', { cx: '11', cy: '11', r: '8' }), n('line', { x1: '21', x2: '16.65', y1: '21', y2: '16.65' }), n('line', { x1: '8', x2: '14', y1: '11', y2: '11' })], p)
export const IconFit = (p: P): ReactElement => svg([n('path', { d: 'M8 3H5a2 2 0 0 0-2 2v3' }), n('path', { d: 'M21 8V5a2 2 0 0 0-2-2h-3' }), n('path', { d: 'M3 16v3a2 2 0 0 0 2 2h3' }), n('path', { d: 'M16 21h3a2 2 0 0 0 2-2v-3' })], p)
export const IconSelect = (p: P): ReactElement => svg([n('rect', { width: '18', height: '18', x: '3', y: '3', rx: '2' }), n('path', { d: 'm9 12 2 2 4-4' })], p)
export const IconStar = (p: P): ReactElement => svg([n('path', { d: 'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z' })], p)
export const IconImageSmall = (p: P): ReactElement => svg([n('rect', { width: '18', height: '18', x: '3', y: '3', rx: '2', ry: '2' }), n('circle', { cx: '9', cy: '9', r: '2' }), n('path', { d: 'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21' })], p)
export const IconAlertCircle = (p: P): ReactElement => svg([n('circle', { cx: '12', cy: '12', r: '10' }), n('line', { x1: '12', x2: '12', y1: '8', y2: '12' }), n('line', { x1: '12', x2: '12.01', y1: '16', y2: '16' })], p)
export const IconMinus = (p: P): ReactElement => svg([n('path', { d: 'M5 12h14' })], p)

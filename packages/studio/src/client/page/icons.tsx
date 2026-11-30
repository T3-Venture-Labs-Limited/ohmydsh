// Lucide icons (ISC, https://lucide.dev) as plain SVG nodes: stroke 1.75 like the design. Generated once; edit freely.
import type { ReactElement } from 'react'

interface P { size?: number; className?: string }
type Node = readonly [string, Record<string, string>]
function svg(paths: readonly Node[], { size = 16, className }: P): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      {paths.map(([tag, attrs], i) => (tag === 'path' ? <path key={i} {...attrs} /> : tag === 'circle' ? <circle key={i} {...attrs} /> : tag === 'rect' ? <rect key={i} {...attrs} /> : tag === 'line' ? <line key={i} {...attrs} /> : <polyline key={i} {...attrs} />))}
    </svg>
  )
}
const ImageNodes: readonly Node[] = [['rect', {"width":"18","height":"18","x":"3","y":"3","rx":"2","ry":"2"}], ['circle', {"cx":"9","cy":"9","r":"2"}], ['path', {"d":"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"}]]
export const IconImage = (p: P): ReactElement => svg(ImageNodes, p)
const VideoNodes: readonly Node[] = [['path', {"d":"m12.296 3.464 3.02 3.956"}], ['path', {"d":"M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z"}], ['path', {"d":"M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"}], ['path', {"d":"m6.18 5.276 3.1 3.899"}]]
export const IconVideo = (p: P): ReactElement => svg(VideoNodes, p)
const EditNodes: readonly Node[] = [['path', {"d":"m11 10 3 3"}], ['path', {"d":"M6.5 21A3.5 3.5 0 1 0 3 17.5a2.62 2.62 0 0 1-.708 1.792A1 1 0 0 0 3 21z"}], ['path', {"d":"M9.969 17.031 21.378 5.624a1 1 0 0 0-3.002-3.002L6.967 14.031"}]]
export const IconEdit = (p: P): ReactElement => svg(EditNodes, p)
const EnhanceNodes: readonly Node[] = [['path', {"d":"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"}], ['path', {"d":"M20 2v4"}], ['path', {"d":"M22 4h-4"}], ['circle', {"cx":"4","cy":"20","r":"2"}]]
export const IconEnhance = (p: P): ReactElement => svg(EnhanceNodes, p)
const RestyleNodes: readonly Node[] = [['path', {"d":"M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"}], ['circle', {"cx":"13.5","cy":"6.5","r":".5","fill":"currentColor"}], ['circle', {"cx":"17.5","cy":"10.5","r":".5","fill":"currentColor"}], ['circle', {"cx":"6.5","cy":"12.5","r":".5","fill":"currentColor"}], ['circle', {"cx":"8.5","cy":"7.5","r":".5","fill":"currentColor"}]]
export const IconRestyle = (p: P): ReactElement => svg(RestyleNodes, p)
const GalleryNodes: readonly Node[] = [['rect', {"width":"7","height":"7","x":"3","y":"3","rx":"1"}], ['rect', {"width":"7","height":"7","x":"14","y":"3","rx":"1"}], ['rect', {"width":"7","height":"7","x":"14","y":"14","rx":"1"}], ['rect', {"width":"7","height":"7","x":"3","y":"14","rx":"1"}]]
export const IconGallery = (p: P): ReactElement => svg(GalleryNodes, p)
const JobsNodes: readonly Node[] = [['path', {"d":"M13 5h8"}], ['path', {"d":"M13 12h8"}], ['path', {"d":"M13 19h8"}], ['path', {"d":"m3 17 2 2 4-4"}], ['path', {"d":"m3 7 2 2 4-4"}]]
export const IconJobs = (p: P): ReactElement => svg(JobsNodes, p)
const SettingsNodes: readonly Node[] = [['path', {"d":"M10 5H3"}], ['path', {"d":"M12 19H3"}], ['path', {"d":"M14 3v4"}], ['path', {"d":"M16 17v4"}], ['path', {"d":"M21 12h-9"}], ['path', {"d":"M21 19h-5"}], ['path', {"d":"M21 5h-7"}], ['path', {"d":"M8 10v4"}], ['path', {"d":"M8 12H3"}]]
export const IconSettings = (p: P): ReactElement => svg(SettingsNodes, p)
const ChevronNodes: readonly Node[] = [['path', {"d":"m6 9 6 6 6-6"}]]
export const IconChevron = (p: P): ReactElement => svg(ChevronNodes, p)
const CloseNodes: readonly Node[] = [['path', {"d":"M18 6 6 18"}], ['path', {"d":"m6 6 12 12"}]]
export const IconClose = (p: P): ReactElement => svg(CloseNodes, p)
const CheckNodes: readonly Node[] = [['path', {"d":"M20 6 9 17l-5-5"}]]
export const IconCheck = (p: P): ReactElement => svg(CheckNodes, p)
const ChatNodes: readonly Node[] = [['path', {"d":"M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"}]]
export const IconChat = (p: P): ReactElement => svg(ChatNodes, p)
const NoSessionNodes: readonly Node[] = [['circle', {"cx":"12","cy":"12","r":"10"}], ['line', {"x1":"9","x2":"15","y1":"15","y2":"9"}]]
export const IconNoSession = (p: P): ReactElement => svg(NoSessionNodes, p)
const PlusNodes: readonly Node[] = [['path', {"d":"M5 12h14"}], ['path', {"d":"M12 5v14"}]]
export const IconPlus = (p: P): ReactElement => svg(PlusNodes, p)
const RetryNodes: readonly Node[] = [['path', {"d":"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"}], ['path', {"d":"M3 3v5h5"}]]
export const IconRetry = (p: P): ReactElement => svg(RetryNodes, p)
const SpinnerNodes: readonly Node[] = [['path', {"d":"M21 12a9 9 0 1 1-6.219-8.56"}]]
export const IconSpinner = (p: P): ReactElement => svg(SpinnerNodes, p)
const WandNodes: readonly Node[] = [['path', {"d":"m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72"}], ['path', {"d":"m14 7 3 3"}], ['path', {"d":"M5 6v4"}], ['path', {"d":"M19 14v4"}], ['path', {"d":"M10 2v2"}], ['path', {"d":"M7 8H3"}], ['path', {"d":"M21 16h-4"}], ['path', {"d":"M11 3H9"}]]
export const IconWand = (p: P): ReactElement => svg(WandNodes, p)
const MenuNodes: readonly Node[] = [['path', {"d":"M4 5h16"}], ['path', {"d":"M4 12h16"}], ['path', {"d":"M4 19h16"}]]
export const IconMenu = (p: P): ReactElement => svg(MenuNodes, p)
const ArrowRightNodes: readonly Node[] = [['path', {"d":"M5 12h14"}], ['path', {"d":"m12 5 7 7-7 7"}]]
export const IconArrowRight = (p: P): ReactElement => svg(ArrowRightNodes, p)
const AlertNodes: readonly Node[] = [['path', {"d":"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"}], ['path', {"d":"M12 9v4"}], ['path', {"d":"M12 17h.01"}]]
export const IconAlert = (p: P): ReactElement => svg(AlertNodes, p)

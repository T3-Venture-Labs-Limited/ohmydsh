// MOUNT POINTS FOR THE MODE VIEWS. Later teams edit only this file to put their view into the page:
//
//   import { ImageView } from '../stage/image/index.js'      // prompt + stage teams
//   import { GalleryView } from '../gallery/index.js'         // gallery team
//   import { EditView } from '../modes/EditMode.js'           // modes team
//   export const modeViews: Partial<Record<Mode, ModeView>> = { image: ImageView, gallery: GalleryView, edit: EditView, ... }
//
// A view is a component receiving `{ mode, scope }`; everything else (draft, stage, gallery filters, detail) it reads and writes
// through `studio-store.ts`. Views fill the area below the top bar (`.sv-outlet`, a flex column with `min-height: 0`), so they own
// their own scrolling. A mode without an entry renders the placeholder. Keep heavy views behind `React.lazy` where it helps.
import type { ComponentType } from 'react'
import { GalleryView } from '../gallery/index.js'
import type { Mode, Scope } from './studio-store.js'
import { ImageView } from '../stage/image/index.js'
import { VideoView } from '../stage/video/index.js'
import { EditView, EnhanceView, RestyleView } from '../modes/index.js'

export interface ModeViewProps { mode: Mode; scope: Scope }
export type ModeView = ComponentType<ModeViewProps>

export const modeViews: Partial<Record<Mode, ModeView>> = {
  image: ImageView,
  video: VideoView,
  edit: EditView,
  enhance: EnhanceView,
  restyle: RestyleView,
  gallery: GalleryView,
}

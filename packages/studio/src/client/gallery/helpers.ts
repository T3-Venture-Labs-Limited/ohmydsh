// Helper images: the masks and grown canvases the Edit mode stores as assets (tagged `mask` / `outpaint`). They are plumbing, not results,
// so the Gallery hides them unless the user asks ("Show helper images" in the ⋯ menu) or filters by one of those tags explicitly.
import { createStore, useStore } from '../workbench/store.js'

export const HELPER_TAGS: readonly string[] = ['mask', 'outpaint']
export const HELPERS_KEY = 'dsh-studio.v2.helpers'

export const isHelperAsset = (asset: { tags?: readonly string[] | undefined }): boolean => (asset.tags ?? []).some((tag) => HELPER_TAGS.includes(tag))

function read(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(HELPERS_KEY) === '1' } catch { return false }
}

export const helperStore = createStore<{ show: boolean }>({ show: read() })

export function setShowHelpers(show: boolean): void {
  helperStore.set({ show })
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(HELPERS_KEY, show ? '1' : '0') } catch { /* storage blocked: the choice lasts for this page load */ }
}

/** True when helper images should be listed: the toggle is on, or the tag filter names one of them. */
export function useShowHelpers(tagFilter?: string): boolean {
  const show = useStore(helperStore, (s) => s.show)
  return show || (tagFilter !== undefined && HELPER_TAGS.includes(tagFilter))
}

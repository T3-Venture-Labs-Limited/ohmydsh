// Where Studio lives (CONTRACT "Placement"): a left-menu entry + keyed `main` panel `dsh-studio` (works with no session open), the scope bridge,
// and the "Open in Studio" bus opener. Written against a structural ctx so tests can drive it with a mock.
import { studioBus } from '../studio-bus.js'
import { parseModeHash } from './hash.js'
import { applyIntent } from './intents.js'
import { IconWand } from './icons.js'
import { pt } from './i18n.js'
import { StudioPageLazy } from './page-loader.js'
import { ScopeBridge, seedBridgeFromStorage } from './scope-bridge.js'

export const PANEL_ID = 'dsh-studio'
/** After Triggers (11) and Skills (20) in the left menu. */
export const PANEL_ORDER = 22
export const BRIDGE_ID = 'studio-scope-bridge'
export const PACKAGE_NAME = '@t3labs/ohmydsh-studio'

type Register = (options: object, component: unknown) => () => void
export interface PlacementCtx {
  slots: { register: Register; inject: (key: string, factory: () => () => void) => void }
  get: (name: never) => unknown
  effect: (fn: () => (() => void) | void, label?: string) => unknown
}

function PanelIcon({ size = 16 }: { size?: number; active?: boolean }) { return <IconWand size={size} /> }

const service = <T,>(ctx: PlacementCtx, name: string): T | undefined => { try { return ctx.get(name as never) as T | undefined } catch { return undefined } }

/** Open the Studio panel (same effect as clicking its left-menu entry). False when the layout service or the panel is not there (yet). */
export function openStudioPanel(ctx: PlacementCtx): boolean {
  const layout = service<{ selectPanel?: (id: string | null) => void }>(ctx, 'layout')
  if (typeof layout?.selectPanel !== 'function') return false
  try { layout.selectPanel(PANEL_ID); return true } catch { return false }
}

/** Studio's settings page: its card on the Plugins page. */
export function openStudioSettings(ctx: PlacementCtx): (() => void) | undefined {
  const nav = service<{ openBundle?: (name: string) => void }>(ctx, 'pluginNavigation')
  if (typeof nav?.openBundle !== 'function') return undefined
  return () => { nav.openBundle!(PACKAGE_NAME) }
}

export function registerPlacement(ctx: PlacementCtx): void {
  const { register, inject } = ctx.slots
  const bound = register.bind(ctx.slots) as Register
  const injectSlot = inject.bind(ctx.slots)

  // Left menu entry + the panel it opens.
  injectSlot('sidebar.panellist', () => bound({ name: 'sidebar.panellist', id: PANEL_ID, order: PANEL_ORDER, label: () => pt('studio') }, PanelIcon))
  injectSlot('main', () => bound({ name: 'main', key: PANEL_ID }, (props: { useSessions?: never; useWorkspaces?: never }) => {
    // Resolved at render time: the plugin navigation service may arrive after boot.
    return <StudioPageLazy useSessions={props.useSessions} useWorkspaces={props.useWorkspaces} openSettings={openStudioSettings(ctx)} />
  }))

  // Scope bridge: invisible, session-scoped.
  injectSlot('conversation.input.right', () => bound({ name: 'conversation.input.right', id: BRIDGE_ID, order: 1000 }, ScopeBridge))
  seedBridgeFromStorage()

  // "Open in Studio" (tool cards and other surfaces): deliver the intent to the store, then open the panel.
  ctx.effect(() => {
    studioBus.setOpener((intent) => { applyIntent(intent); openStudioPanel(ctx) })
    return () => { studioBus.setOpener(undefined) }
  }, 'dsh-studio: open-in-studio bridge')

  // Deep link `#dsh-studio=<mode>`: open the panel once the layout has registered it.
  if (typeof location !== 'undefined' && parseModeHash(location.hash) !== undefined) {
    ctx.effect(() => {
      let tries = 0
      let timer: ReturnType<typeof setTimeout> | undefined
      const attempt = (): void => { if (openStudioPanel(ctx) || ++tries > 20) return; timer = setTimeout(attempt, 250) }
      timer = setTimeout(attempt, 0)
      return () => { if (timer !== undefined) clearTimeout(timer) }
    }, 'dsh-studio: deep link')
  }
}

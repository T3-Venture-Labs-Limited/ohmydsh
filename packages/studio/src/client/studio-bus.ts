// Cross-surface intents ("open in composer", "open in HyperFrames", "show asset") shared between the boot bundle
// (slots, tool cards' openers) and the lazy workbench chunk. Lives on globalThis because chunks are self-contained.
import { sharedState } from './shared-state.js'

export type StudioTab = 'create' | 'gallery' | 'styles' | 'video'

export interface ComposerPrefill {
  op?: 'generate' | 'edit' | 'upscale' | 'animate' | 'restyle' | 'extend'
  kind?: 'image' | 'video'
  modelId?: string
  prompt?: string
  negativePrompt?: string
  params?: Record<string, string | number | boolean>
  /** Asset ids to place in tray slots. */
  source?: string
  references?: string[]
  firstFrame?: string
  lastFrame?: string
  video?: string
}

export type StudioIntent =
  | { tab: 'create'; prefill?: ComposerPrefill }
  | { tab: 'gallery'; assetId?: string }
  | { tab: 'styles' }
  | { tab: 'video'; assetIds?: string[] }

interface Bus {
  pending: StudioIntent | undefined
  listeners: Set<(intent: StudioIntent) => void>
  /** Registered by the boot bundle: delivers the intent to the page store and opens the Studio panel (`selectPanel`). */
  opener: ((intent: StudioIntent) => void) | undefined
  /** Registered by the boot bundle when the workspace navigation service exists: opens a chat by session id. */
  chatOpener?: ((sessionId: string) => void) | undefined
}

const bus = (): Bus => sharedState<Bus>('studioBus', () => ({ pending: undefined, listeners: new Set(), opener: undefined }))

export const studioBus = {
  /**
   * Ask Studio to do something. The opener (boot bundle) applies the intent to the page store and opens the panel, so nothing needs
   * to be mounted. Listeners (views that need more than the store) get it too; an intent the store cannot finish alone
   * (`video`: the HyperFrames hand-off) stays pending until a listener subscribes.
   */
  emit(intent: StudioIntent): void {
    const b = bus()
    b.opener?.(intent)
    if (b.listeners.size === 0) { if (b.opener === undefined || intent.tab === 'video') b.pending = intent; return }
    for (const listener of b.listeners) listener(intent)
  },
  /** A mounted workbench consumes intents; a pending one (emitted before mount) is delivered on subscribe. */
  subscribe(listener: (intent: StudioIntent) => void): () => void {
    const b = bus()
    b.listeners.add(listener)
    if (b.pending !== undefined) { const intent = b.pending; b.pending = undefined; queueMicrotask(() => { listener(intent) }) }
    return () => { b.listeners.delete(listener) }
  },
  setOpener(opener: ((intent: StudioIntent) => void) | undefined): void { bus().opener = opener },
  /** Open a chat (the "Open chat" action on assets collected from agent tool results). */
  openChat(sessionId: string): boolean { const open = bus().chatOpener; if (open === undefined) return false; open(sessionId); return true },
  canOpenChat(): boolean { return bus().chatOpener !== undefined },
  setChatOpener(opener: ((sessionId: string) => void) | undefined): void { bus().chatOpener = opener },
}

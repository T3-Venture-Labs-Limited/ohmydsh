// The Studio page: the keyed `main` panel `dsh-studio` (global panel in the left menu, no session needed).
// Top bar + ModeOutlet. State lives in studio-store.ts; views are registered in mode-registry.ts.
import { useEffect } from 'react'
import { useKitStyles } from '../../kit/index.js'
import { retainLive } from '../workbench/live.js'
import { clearModeHash, parseModeHash, writeModeHash } from './hash.js'
import { ModeOutlet } from './ModeOutlet.js'
import { seedBridgeFromStorage } from './scope-bridge.js'
import { useScopeSync } from './scope-sync.js'
import type { HostHooks } from './ScopePill.js'
import { TopBar } from './TopBar.js'
import { setMode, useStudio } from './studio-store.js'
import cssText from './page.css?inline'

/** Ref-counted <style> while any page surface is mounted (the lazy chunk keeps no CSS behind when the panel closes). */
let mounted = 0
let tag: HTMLStyleElement | undefined
function usePageStyles(): void {
  useEffect(() => {
    if (mounted++ === 0) { tag = document.createElement('style'); tag.dataset.plugin = 'dsh-studio-page'; tag.textContent = cssText; document.head.appendChild(tag) }
    return () => { if (--mounted === 0) { tag?.remove(); tag = undefined } }
  }, [])
}

const noHook = ((select: (state: never) => unknown) => select({} as never)) as HostHooks['useSessions']

export interface StudioPageProps {
  /** DSH's `useSessions` / `useWorkspaces` selector hooks (standard props of a `main` entry). */
  useSessions?: HostHooks['useSessions'] | undefined
  useWorkspaces?: HostHooks['useWorkspaces'] | undefined
  /** Open Studio's settings page (Plugins → Studio). */
  openSettings?: (() => void) | undefined
}

export function StudioPage({ useSessions = noHook, useWorkspaces = noHook as HostHooks['useWorkspaces'], openSettings }: StudioPageProps) {
  useKitStyles() // the page's own CSS reads the kit's tone variables (--dk-faint …)
  usePageStyles()
  const mode = useStudio((s) => s.mode)
  const scope = useStudio((s) => s.scope)
  useScopeSync(useSessions, useWorkspaces)
  useEffect(() => retainLive(), [])
  useEffect(() => { seedBridgeFromStorage() }, [])

  // Deep link: `#dsh-studio=<mode>` picks the mode on open; the mode is mirrored there while the panel is showing.
  useEffect(() => {
    const fromHash = parseModeHash(location.hash)
    if (fromHash !== undefined) setMode(fromHash)
    return () => { clearModeHash() }
  }, [])
  useEffect(() => { writeModeHash(mode) }, [mode])
  useEffect(() => {
    const onHash = (): void => { const next = parseModeHash(location.hash); if (next !== undefined) setMode(next) }
    window.addEventListener('hashchange', onHash)
    return () => { window.removeEventListener('hashchange', onHash) }
  }, [])

  return (
    <div className="sv-page" data-studio-page="" data-mode={mode}>
      <TopBar mode={mode} onMode={setMode} openSettings={openSettings} useSessions={useSessions} useWorkspaces={useWorkspaces} />
      <ModeOutlet mode={mode} scope={scope} />
    </div>
  )
}

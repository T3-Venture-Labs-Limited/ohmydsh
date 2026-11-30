// Top bar: "Studio" title with icon (left), the Dock (centre), scope pill + jobs + settings (right).
// Wide: one row on a 3-column grid. Narrow (container < 640px): title/jobs/settings, then the dock, then the scope pill (design 15).
import { Dock } from './Dock.js'
import { IconSettings, IconWand } from './icons.js'
import { pt } from './i18n.js'
import { JobsIndicator } from './JobsIndicator.js'
import { ScopePill, type HostHooks } from './ScopePill.js'
import type { Mode } from './studio-store.js'

export interface TopBarProps extends HostHooks {
  mode: Mode
  onMode: (mode: Mode) => void
  /** Opens Studio's settings page (Plugins → Studio). Absent when the host has no plugin navigation. */
  openSettings?: (() => void) | undefined
}

export function TopBar({ mode, onMode, openSettings, useSessions, useWorkspaces }: TopBarProps) {
  return (
    <header className="sv-top" data-studio-topbar="" data-window-drag="">
      <div className="sv-top-left"><IconWand size={16} /><h1 className="sv-title">{pt('studio')}</h1></div>
      <div className="sv-top-dock"><Dock mode={mode} onChange={onMode} /></div>
      <div className="sv-top-right">
        <div className="sv-top-scope"><ScopePill useSessions={useSessions} useWorkspaces={useWorkspaces} /></div>
        <div className="sv-top-jobs"><JobsIndicator /></div>
        <button
          type="button"
          className="sv-iconbtn sv-top-gear"
          aria-label={pt('settings')}
          title={openSettings === undefined ? pt('settingsUnavailable') : pt('settings')}
          disabled={openSettings === undefined}
          data-studio-settings=""
          onClick={() => { openSettings?.() }}
        >
          <IconSettings size={16} />
        </button>
      </div>
    </header>
  )
}

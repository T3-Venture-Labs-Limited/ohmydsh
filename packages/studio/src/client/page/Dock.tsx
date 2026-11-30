// The mode switch in the top bar: Image · Video · Edit · Enhance · Restyle │ Gallery. A WAI-ARIA tablist (automatic activation):
// Left/Right (and Up/Down) walk and wrap, Home/End jump, the selected item is the only tab stop.
import { useEffect, useRef, type KeyboardEvent, type ReactElement } from 'react'
import { IconEdit, IconEnhance, IconGallery, IconImage, IconRestyle, IconVideo } from './icons.js'
import { pt, type Key } from './i18n.js'
import { MODES, type Mode } from './studio-store.js'

const ICONS: Record<Mode, (p: { size?: number }) => ReactElement> = { image: IconImage, video: IconVideo, edit: IconEdit, enhance: IconEnhance, restyle: IconRestyle, gallery: IconGallery }
export const dockLabel = (mode: Mode): string => pt(mode satisfies Key)

type Walk = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'
export const isWalkKey = (key: string): key is Walk => key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown' || key === 'Home' || key === 'End'

/** The mode a walk key moves to from `from` (arrows wrap). Pure, for tests. */
export function nextMode(from: Mode, key: Walk, modes: readonly Mode[] = MODES): Mode {
  if (key === 'Home') return modes[0] ?? from
  if (key === 'End') return modes[modes.length - 1] ?? from
  const at = modes.indexOf(from)
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1
  return modes[(((at + step) % modes.length) + modes.length) % modes.length] ?? from
}

export function Dock({ mode, onChange }: { mode: Mode; onChange: (next: Mode) => void }) {
  const list = useRef<HTMLDivElement>(null)

  // Keep keyboard focus on the selected tab after a walk key changed the mode, and keep it visible in the scrolling (narrow) dock.
  useEffect(() => {
    const root = list.current
    const selected = root?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')
    if (root === null || selected === null || selected === undefined) return
    if (root.contains(document.activeElement)) selected.focus()
    selected.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  }, [mode])

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (!isWalkKey(event.key)) return
    event.preventDefault()
    const target = nextMode(mode, event.key)
    if (target !== mode) onChange(target)
  }

  return (
    <div ref={list} role="tablist" aria-label={pt('dock')} className="sv-dock" data-studio-dock="">
      {MODES.map((value) => {
        const Icon = ICONS[value]
        const selected = value === mode
        return (
          <span key={value} className="sv-dock-slot">
            {value === 'gallery' && <span className="sv-dock-sep" aria-hidden="true" />}
            <button
              type="button"
              role="tab"
              id={`sv-dock-${value}`}
              aria-selected={selected}
              aria-controls="sv-outlet"
              tabIndex={selected ? 0 : -1}
              className={`sv-dock-item${selected ? ' is-selected' : ''}`}
              data-studio-dock-item=""
              data-mode={value}
              onClick={() => { if (!selected) onChange(value) }}
              onKeyDown={onKeyDown}
            >
              <Icon size={16} />
              <span className="sv-dock-label">{dockLabel(value)}</span>
            </button>
          </span>
        )
      })}
    </div>
  )
}

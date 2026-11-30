// The floating tool palette of Edit (Inpaint / Expand): Brush, Eraser, Expand, then Undo / Redo, then Clear. Every button has a tooltip with its
// shortcut; the shortcuts themselves are registered by `usePaletteKeys` (never while typing).
import { useEffect, useRef, type ReactElement } from 'react'
import { Tooltip } from '../../kit/index.js'
import { tm } from './i18n.js'
import { IconBrush, IconEraser, IconExpand, IconRedo, IconTrash, IconUndo } from './icons.js'
import { isTyping, paletteKey, type PaletteKey, type Tool } from './mask-painter.js'

export interface PaletteProps {
  tool: Tool
  onTool: (tool: Tool) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onClear: () => void
  /** A job is running: the tools are inert. */
  disabled?: boolean
}

export function Palette({ tool, onTool, canUndo, canRedo, onUndo, onRedo, onClear, disabled = false }: PaletteProps) {
  const tools: { id: Tool; label: string; icon: ReactElement }[] = [
    { id: 'brush', label: tm('keyBrush'), icon: <IconBrush size={18} /> },
    { id: 'eraser', label: tm('keyEraser'), icon: <IconEraser size={18} /> },
    { id: 'expand', label: tm('keyExpand'), icon: <IconExpand size={18} /> },
  ]
  return (
    <div className="svm-palette" role="toolbar" aria-label={tm('palette')} aria-orientation="vertical" data-palette="">
      {tools.map((t) => (
        <Tooltip key={t.id} label={t.label} side="right">
          <button type="button" className="svm-pal-b" data-tool={t.id} aria-label={t.label} aria-pressed={tool === t.id} disabled={disabled} onClick={() => { onTool(t.id) }}>{t.icon}</button>
        </Tooltip>
      ))}
      <span className="svm-pal-sep" role="separator" aria-hidden="true" />
      <Tooltip label={tm('keyUndo')} side="right"><button type="button" className="svm-pal-b" data-action="undo" aria-label={tm('keyUndo')} disabled={disabled || !canUndo} onClick={onUndo}><IconUndo size={18} /></button></Tooltip>
      <Tooltip label={tm('keyRedo')} side="right"><button type="button" className="svm-pal-b" data-action="redo" aria-label={tm('keyRedo')} disabled={disabled || !canRedo} onClick={onRedo}><IconRedo size={18} /></button></Tooltip>
      <span className="svm-pal-sep" role="separator" aria-hidden="true" />
      <Tooltip label={tm('keyClear')} side="right"><button type="button" className="svm-pal-b" data-action="clear" aria-label={tm('keyClear')} disabled={disabled || !canUndo} onClick={onClear}><IconTrash size={18} /></button></Tooltip>
    </div>
  )
}

export interface PaletteKeyHandlers { onTool: (tool: Tool) => void; onUndo: () => void; onRedo: () => void; onBrush: (direction: 1 | -1) => void }

/**
 * Register the palette shortcuts on the window: B brush, E eraser, X expand, [ ] brush size, Ctrl+Z undo, Ctrl+Shift+Z / Ctrl+Y redo.
 * Ignored while the focus is in a text field (the prompt box!), while a dialog or popover is open, and when disabled.
 */
export function usePaletteKeys(enabled: boolean, handlers: PaletteKeyHandlers): void {
  const latest = useRef(handlers)
  latest.current = handlers
  useEffect(() => {
    if (!enabled) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.repeat && (event.key === 'b' || event.key === 'e' || event.key === 'x')) return
      if (isTyping(event.target) || isTyping(document.activeElement)) return
      if (document.querySelector('.dk-popover, [role="dialog"][aria-modal="true"]') !== null) return
      const key: PaletteKey | null = paletteKey(event)
      if (key === null) return
      event.preventDefault()
      const h = latest.current
      if (key.type === 'tool') h.onTool(key.tool)
      else if (key.type === 'undo') h.onUndo()
      else if (key.type === 'redo') h.onRedo()
      else h.onBrush(key.direction)
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey) }
  }, [enabled])
}

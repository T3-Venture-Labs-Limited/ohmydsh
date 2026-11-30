// "Make a video edit (HyperFrames)": the existing hand-off, unchanged. The old HyperFramesPane (project list, "new project from these clips",
// embedded preview, import renders) runs inside a dialog; it needs the workbench stylesheet and context, provided here.
import { useEffect, useMemo, type ReactElement } from 'react'
import { Modal } from '../../kit/index.js'
import { WorkbenchContext, type WorkbenchApi } from '../workbench/ctx.js'
import { HyperFramesPane } from '../workbench/hyperframes.js'
import workbenchCss from '../workbench/studio.css?inline'
import { gt } from './i18n.js'

const noop = (): void => undefined

/** Ref-counted <style> for the pane's `st-` classes while the dialog is open. */
let mounted = 0
let tag: HTMLStyleElement | undefined
function useWorkbenchStyles(active: boolean): void {
  useEffect(() => {
    if (!active) return
    if (mounted++ === 0) { tag = document.createElement('style'); tag.dataset['plugin'] = 'dsh-studio-gallery-hf'; tag.textContent = workbenchCss; document.head.appendChild(tag) }
    return () => { if (--mounted === 0) { tag?.remove(); tag = undefined } }
  }, [active])
}

export function HyperFramesDialog({ clipIds, onClose, toast }: { clipIds: string[] | undefined; onClose: () => void; toast: (message: string, tone?: 'ok' | 'err') => void }): ReactElement | null {
  const open = clipIds !== undefined
  useWorkbenchStyles(open)
  const api = useMemo<WorkbenchApi>(() => ({ go: () => undefined, openAsset: () => undefined, compose: () => undefined, hyperframes: () => undefined, toast, wide: true }), [toast])
  if (!open) return null
  return (
    <Modal open onClose={onClose} title={gt('videoEditTitle')} closeLabel={gt('close')} className="svgal-dialog svgal-dialog--xl">
      <WorkbenchContext.Provider value={api}>
        <div className="st-root svgal-hf"><HyperFramesPane clipIds={clipIds} onClipsConsumed={noop} /></div>
      </WorkbenchContext.Provider>
    </Modal>
  )
}

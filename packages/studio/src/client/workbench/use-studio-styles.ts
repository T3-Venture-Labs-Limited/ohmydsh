import { useEffect } from 'react'
import { useKitStyles } from '../../kit/styles.js'
import cssText from './studio.css?inline'

/** The workbench stylesheet (HyperFrames pane, tool cards, shared widgets), injected while any such surface is mounted (ref-counted). */
let mounted = 0
let tag: HTMLStyleElement | undefined
export function useStudioStyles(): void {
  useKitStyles()
  useEffect(() => {
    if (mounted++ === 0) { tag = document.createElement('style'); tag.dataset.plugin = 'dsh-studio-workbench'; tag.textContent = cssText; document.head.appendChild(tag) }
    return () => { if (--mounted === 0) { tag?.remove(); tag = undefined } }
  }, [])
}

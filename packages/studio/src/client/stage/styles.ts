// Ref-counted <style> for the stage while any stage surface is mounted (same pattern as the page shell; the lazy chunk keeps no CSS behind).
import { useEffect } from 'react'
import cssText from './stage.css?inline'

let mounted = 0
let tag: HTMLStyleElement | undefined
export function useStageStyles(): void {
  useEffect(() => {
    if (mounted++ === 0) { tag = document.createElement('style'); tag.dataset.plugin = 'dsh-studio-stage'; tag.textContent = cssText; document.head.appendChild(tag) }
    return () => { if (--mounted === 0) { tag?.remove(); tag = undefined } }
  }, [])
}

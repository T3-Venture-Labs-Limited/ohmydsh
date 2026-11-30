// Ref-counted <style> for the mode views while any of them is mounted (same pattern as the stage and the page shell).
import { useEffect } from 'react'
import cssText from './modes.css?inline'

let mounted = 0
let tag: HTMLStyleElement | undefined
export function useModesStyles(): void {
  useEffect(() => {
    if (mounted++ === 0) { tag = document.createElement('style'); tag.dataset.plugin = 'dsh-studio-modes'; tag.textContent = cssText; document.head.appendChild(tag) }
    return () => { if (--mounted === 0) { tag?.remove(); tag = undefined } }
  }, [])
}

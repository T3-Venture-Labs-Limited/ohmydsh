// "Open in Studio" intents (studioBus) → the page store. The boot bundle wires `applyIntent` as the bus opener and then opens the panel,
// so it works while the page is not mounted (the lazy chunk reads the store on mount).
import type { StudioIntent, ComposerPrefill } from '../studio-bus.js'
import { applyDraft, modeForOp, openDetail, setMode, type InputRole, type MakeMode, type ModeDraft } from './studio-store.js'

/** The inputs a legacy composer prefill carried, as store roles. */
export function prefillInputs(prefill: ComposerPrefill): { role: InputRole; assetId: string }[] {
  const out: { role: InputRole; assetId: string }[] = []
  if (prefill.source !== undefined) out.push({ role: 'source', assetId: prefill.source })
  for (const assetId of prefill.references ?? []) out.push({ role: 'reference', assetId })
  if (prefill.firstFrame !== undefined) out.push({ role: 'startFrame', assetId: prefill.firstFrame })
  if (prefill.lastFrame !== undefined) out.push({ role: 'endFrame', assetId: prefill.lastFrame })
  if (prefill.video !== undefined) out.push({ role: 'video', assetId: prefill.video })
  return out
}

/** Which mode a prefill belongs to (op first, then the requested output kind). */
export const modeOfPrefill = (prefill: ComposerPrefill): MakeMode => modeForOp(prefill.op, prefill.kind)

/** Deliver an intent to the store: set the mode and the inputs. */
export function applyIntent(intent: StudioIntent): void {
  switch (intent.tab) {
    case 'create': {
      const prefill = intent.prefill
      if (prefill === undefined) { setMode('image'); return }
      const mode = modeOfPrefill(prefill)
      const inputs = prefillInputs(prefill)
      const params: ModeDraft['params'] = { ...(prefill.params ?? {}) }
      if (prefill.negativePrompt !== undefined && prefill.negativePrompt !== '') params['negative_prompt'] = prefill.negativePrompt
      applyDraft(mode, { prompt: prefill.prompt ?? '', params, inputs, ...(prefill.modelId === undefined ? {} : { modelId: prefill.modelId }), ...(prefill.op === undefined ? {} : { op: prefill.op }) })
      return
    }
    case 'gallery':
      if (intent.assetId === undefined) setMode('gallery'); else openDetail(intent.assetId)
      return
    case 'styles':
      // The styles library lives in the prompt box now.
      setMode('image')
      return
    case 'video':
      // HyperFrames hand-off: the gallery owns it (selection actions). Show the gallery; the bus keeps the intent pending for it.
      setMode('gallery')
      return
  }
}

/** Intents the store alone cannot finish: kept pending on the bus for a mounted view to consume. */
export const needsViewIntent = (intent: StudioIntent): boolean => intent.tab === 'video'

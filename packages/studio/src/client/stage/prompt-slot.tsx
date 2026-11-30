// The prompt box slot. Until the prompt branch lands (src/client/prompt, `PromptBox`), this placeholder has the same props and carries the
// composer card hook. When the prompt branch is merged, replace the body of `PromptSlot` with `<PromptBox {...props} />` (one line, nothing else changes).
import type { MakeMode } from '../page/studio-store.js'
import { updateDraft, useStudio } from '../page/studio-store.js'
import { ts } from './i18n.js'

export interface PromptSlotProps { mode: MakeMode; variant?: 'hero' | 'docked'; placeholder?: string }

export function PromptSlot({ mode, variant = 'docked', placeholder }: PromptSlotProps) {
  const prompt = useStudio((s) => s.drafts[mode].prompt)
  return (
    <div className={`svs-ph svs-ph-${variant}`} data-composer-card="" data-studio-prompt="" data-variant={variant}>
      <textarea
        className="svs-ph-text" rows={variant === 'hero' ? 2 : 1} value={prompt} aria-label={placeholder ?? ts(mode === 'video' ? 'promptPlaceholderVideo' : 'promptPlaceholderImage')}
        placeholder={placeholder ?? ts(mode === 'video' ? 'promptPlaceholderVideo' : 'promptPlaceholderImage')}
        onChange={(e) => { updateDraft(mode, { prompt: e.target.value }) }}
      />
    </div>
  )
}

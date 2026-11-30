// The prompt box slot of the stage views: the real PromptBox (src/client/prompt), kept behind one component so the views stay unchanged.
import { PromptBox } from '../prompt/index.js'
import type { MakeMode } from '../page/studio-store.js'

export interface PromptSlotProps { mode: MakeMode; variant?: 'hero' | 'docked'; placeholder?: string }

export function PromptSlot({ mode, variant = 'docked', placeholder }: PromptSlotProps) {
  return <PromptBox mode={mode} variant={variant} {...(placeholder === undefined ? {} : { placeholder })} />
}

// The prompt box slot used by the stage views: the real Studio PromptBox (src/client/prompt).
import type { MakeMode } from '../page/studio-store.js'
import { PromptBox } from '../prompt/index.js'

export interface PromptSlotProps { mode: MakeMode; variant?: 'hero' | 'docked'; placeholder?: string }

export function PromptSlot(props: PromptSlotProps) {
  return <PromptBox {...props} />
}

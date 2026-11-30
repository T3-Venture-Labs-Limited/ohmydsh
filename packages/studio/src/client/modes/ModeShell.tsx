// The grid every mode view shares with the image view: stage area in the centre, a rail on the right edge (a strip when narrow), the prompt box
// docked at the bottom. The stage CSS (`svs-`) provides the layout; `svm-` adds what the source modes need.
import type { ReactNode } from 'react'
import { StageToasts, useStageStyles } from '../stage/index.js'
import { PromptSlot } from '../stage/prompt-slot.js'
import type { MakeMode } from '../page/studio-store.js'
import { useModesStyles } from './styles.js'

export function ModeShell({ mode, state, stage, rail }: { mode: MakeMode; state: 'empty' | 'source'; stage: ReactNode; rail: ReactNode }) {
  useStageStyles()
  useModesStyles()
  return (
    <div className="svs-view svm-view" data-svs-view={mode} data-svm-view={mode} data-state={state}>
      <div className="svs-body svm-body">
        {stage}
        {rail}
      </div>
      <div className="svs-dock"><PromptSlot mode={mode} variant="docked" /></div>
      <StageToasts />
    </div>
  )
}

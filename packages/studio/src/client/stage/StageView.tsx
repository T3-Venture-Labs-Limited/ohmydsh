// A mode view of the stage (image, video): stage area in the centre, RecentRail on the right edge, the prompt box docked at the bottom.
// With nothing on the stage the area shows the EmptyState and the prompt box becomes the hero variant inside it.
import { useStudio, type MakeMode, type Scope } from '../page/studio-store.js'
import { useBatch } from './data.js'
import { EmptyState } from './EmptyState.js'
import { PromptSlot } from './prompt-slot.js'
import { RecentRail } from './RecentRail.js'
import { ResultStageView } from './ResultStage.js'
import { StageToasts } from './toast.js'
import { useStageStyles } from './styles.js'

export interface StageViewProps { mode: Extract<MakeMode, 'image' | 'video'>; scope: Scope }

export function StageView({ mode, scope }: StageViewProps) {
  useStageStyles()
  const batch = useBatch(mode)
  const hasStage = useStudio((s) => s.stage[mode].jobIds.length > 0 || s.stage[mode].assetIds.length > 0)
  const empty = !hasStage || batch.view.phase === 'empty'
  return (
    <div className="svs-view" data-svs-view={mode} data-empty={empty ? 'true' : 'false'}>
      <div className="svs-body">
        {empty
          ? <EmptyState mode={mode} scope={scope}><PromptSlot mode={mode} variant="hero" /></EmptyState>
          : <ResultStageView mode={mode} scope={scope} batch={batch} />}
        <RecentRail mode={mode} scope={scope} />
      </div>
      {!empty && <div className="svs-dock"><PromptSlot mode={mode} variant="docked" /></div>}
      <StageToasts />
    </div>
  )
}

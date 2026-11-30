// ENHANCE (design 07) and RESTYLE (design 08): a source (image or video for Enhance, video for Restyle) in a drop zone; with a source, the source and
// its result side by side / on a slider / single, the versions rail, and the result actions. Generating and failed states reuse the stage's pieces.
import { useMemo } from 'react'
import { useKitStyles } from '../../kit/index.js'
import { labelOf } from '../workbench/live.js'
import { cacheAssets } from '../workbench/gallery-data.js'
import type { AssetRecord } from '../workbench/types.js'
import type { ModeViewProps } from '../page/mode-registry.js'
import type { Scope } from '../page/studio-store.js'
import type { SendTarget } from '../stage/actions.js'
import { useBox } from '../stage/box.js'
import { useNow } from '../stage/data.js'
import { MetaLine } from '../stage/MetaLine.js'
import { RecentRail, ResultActions, useStageStyles } from '../stage/index.js'
import { CompareStage, dimensionsOf } from './CompareStage.js'
import { setSourceInput, useModeSource, useStageVersions, type SourceMode } from './data.js'
import { DropZone } from './DropZone.js'
import { tm } from './i18n.js'
import { FailureBanner, ProgressRow } from './JobStatus.js'
import { ModeShell } from './ModeShell.js'
import { VersionsRail, type RailEntry } from './VersionsRail.js'
import { scaleLabel, versionLabel } from './versions.js'

/** Room under the stage for the meta line, the transport / view switch and the action row (per mode and media kind). */
const reservedFor = (mode: CompareMode, video: boolean): number => (mode === 'restyle' ? 262 : video ? 232 : 184)

type CompareMode = Extract<SourceMode, 'enhance' | 'restyle'>

function CompareView({ mode, scope }: { mode: CompareMode; scope: Scope }) {
  useKitStyles()
  const { id, asset } = useModeSource(mode)
  if (id === undefined) {
    return <ModeShell mode={mode} state="empty" stage={<div className="svs-stage svm-stage"><DropZone mode={mode} scope={scope} /></div>}
      rail={<RecentRail mode={mode} scope={scope} onPick={(picked) => { cacheAssets([picked]); setSourceInput(mode, picked) }} />} />
  }
  return <CompareWorkspace mode={mode} scope={scope} sourceId={id} source={asset} />
}

const seconds = (a: AssetRecord): string | undefined => (a.durationMs === undefined ? undefined : tm('sourceSeconds', { n: Math.round(a.durationMs / 1000) }))

export const enhanceLabels = (before: AssetRecord, after: AssetRecord | undefined): { before: string; after: string } => {
  const b = dimensionsOf(before); const a = after === undefined ? undefined : dimensionsOf(after)
  const scale = after === undefined ? undefined : scaleLabel(before, after)
  return {
    before: [tm('before'), b].filter((x) => x !== undefined).join(' · '),
    after: [tm('after'), scale, a].filter((x) => x !== undefined).join(' · '),
  }
}
export const restyleLabels = (before: AssetRecord, after: AssetRecord | undefined): { before: string; after: string } => {
  const strength = after?.params?.['strength']
  return {
    before: [tm('panelSource'), before.title, seconds(before)].filter((x) => x !== undefined && x !== '').join(' · '),
    after: [tm('panelResult'), after?.modelId === undefined ? undefined : labelOf(after.modelId), typeof strength === 'number' ? `${String(Math.round(strength <= 1 ? strength * 100 : strength))}%` : undefined].filter((x) => x !== undefined).join(' · '),
  }
}

function CompareWorkspace({ mode, scope, sourceId, source }: { mode: CompareMode; scope: Scope; sourceId: string; source: AssetRecord | undefined }) {
  useStageStyles()
  const stage = useStageVersions(mode, sourceId, 'latest')
  const { batch, root, versions, shown } = stage
  const busy = batch.view.phase === 'active' || batch.view.phase === 'loading'
  const now = useNow(busy, 1000)
  const [outer, box] = useBox()
  const before = root ?? source
  const after = shown !== undefined && before !== undefined && shown.id !== before.id ? shown : undefined
  const labels = before === undefined ? undefined : (mode === 'enhance' ? enhanceLabels : restyleLabels)(before, after)

  const entries: RailEntry[] = useMemo(() => {
    const list: RailEntry[] = versions.map((v, i) => ({ asset: v, label: (mode === 'enhance' ? scaleLabel(before, v) : undefined) ?? versionLabel(i), current: v.id === sourceId }))
    list.reverse()
    if (root !== undefined) list.push({ asset: root, label: tm('source'), current: root.id === sourceId })
    return list
  }, [versions, root, mode, before, sourceId])

  const targets: readonly SendTarget[] = mode === 'restyle' ? ['extend', 'enhance'] : before?.kind === 'video' ? ['restyle', 'extend'] : ['edit', 'video', 'reference']
  const stageNode = (
    <div className="svs-stage svm-stage" ref={outer} data-phase={batch.view.phase} data-svm-stage={mode}>
      <div className="svm-stage-in">
        {before === undefined || labels === undefined
          ? <div className="svs-tile-skeleton svm-skeleton" style={{ width: Math.min(box.width, 640), height: 360 }} aria-busy="true" />
          : (
            <CompareStage key={before.id} before={before} after={after} beforeLabel={labels.before} afterLabel={labels.after} box={{ width: box.width, height: Math.max(120, box.height - reservedFor(mode, before.kind === 'video')) }}
              defaultMode={mode === 'restyle' ? 'side-by-side' : 'slider'} switcher={mode === 'restyle' ? 'text' : 'icons'} busy={busy} />
          )}
        <div className="svs-under svm-under">
          {after !== undefined && <MetaLine assets={[after]} job={batch.job} request={batch.request} scope={scope} now={now} />}
          {after === undefined && !busy && before !== undefined && <p className="svs-muted svm-hint">{tm(mode === 'restyle' ? 'resultPending' : 'sourceOnly')}</p>}
          {busy && <ProgressRow batch={batch} />}
          <FailureBanner mode={mode} batch={batch} />
          {!busy && after !== undefined && <ResultActions mode={mode} assets={[after]} job={batch.job} hide={['variations', ...(mode === 'enhance' ? (['copyPrompt'] as const) : [])]} targets={targets} />}
        </div>
      </div>
    </div>
  )
  return <ModeShell mode={mode} state="source" stage={stageNode} rail={<VersionsRail entries={entries} selectedId={shown?.id} galleryKind={mode === 'restyle' ? 'video' : undefined} onPick={(entry) => { stage.pick(entry.asset.id) }} />} />
}

export function EnhanceView({ scope }: ModeViewProps) { return <CompareView mode="enhance" scope={scope} /> }
export function RestyleView({ scope }: ModeViewProps) { return <CompareView mode="restyle" scope={scope} /> }

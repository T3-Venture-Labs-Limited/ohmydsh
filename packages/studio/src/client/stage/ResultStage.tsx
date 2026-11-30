// The stage of a mode: the latest batch (store.stage[mode]: job ids → live job state → asset ids) drawn large, fitted to the available box without
// scrolling. Images: 1 single, 2 side by side, 3-4 two by two. Video: one player. Generating: same-size tiles with shimmer, progress, ETA, Cancel.
// Failed / canceled: an error card with Retry. Under the result: the meta line and the action row.
import { useState } from 'react'
import { Button } from '../../kit/index.js'
import { setStage, type MakeMode, type Scope } from '../page/studio-store.js'
import { IconAlert, IconRetry } from '../page/icons.js'
import type { AssetRecord, JobView } from '../workbench/types.js'
import { cancelJob, retryJob } from './actions.js'
import { batchAspect, etaLabel, etaSeconds, fitTiles, jobLine, TILE_GAP } from './batch.js'
import { useBox, useHeight } from './box.js'
import { useBatch, useNow, type StageBatch } from './data.js'
import { useDeleteFlow } from './delete-flow.js'
import { ts } from './i18n.js'
import { Lightbox } from './Lightbox.js'
import { MetaLine } from './MetaLine.js'
import { VideoGenerating, VideoPlayer } from './Player.js'
import { ResultActions } from './ResultActions.js'
import { PendingTile, ResultTile, SkeletonTile } from './Tile.js'
import { errorMessage, toast } from './toast.js'

/** Vertical room kept under the result for the meta line and the action row until the real height of that block is measured. */
export const RESERVED_HEIGHT = 132
/** The block under the result never needs less than this, nor is it wider than this when the picture is narrower than it. */
const UNDER_MIN = 96
export const UNDER_MAX_WIDTH = 780
/** Gap between the result and the block under it, plus a little air above the prompt box. */
const UNDER_GAP = 20
/** A single player does not grow beyond this (the design's 880 px, a little roomier for wide stages). */
export const VIDEO_MAX_WIDTH = 960
const isVideoMode = (mode: MakeMode): boolean => mode === 'video' || mode === 'restyle'

export interface ResultStageProps { mode: MakeMode; scope: Scope }

/** Self-contained: reads the batch itself. Views that also need the batch call `useBatch` and render `ResultStageView`. */
export function ResultStage({ mode, scope }: ResultStageProps) {
  const batch = useBatch(mode)
  return <ResultStageView mode={mode} scope={scope} batch={batch} />
}

/**
 * The block under a picture that is narrower than its actions gets the room to the right of the picture's left edge (left-aligned with it, never
 * past the stage), so the action row stays on one line where it can instead of wrapping under a small picture.
 */
export function underStyle(resultWidth: number, stageWidth: number): React.CSSProperties | undefined {
  const room = Math.floor((stageWidth + resultWidth) / 2)
  const wanted = Math.min(UNDER_MAX_WIDTH, room)
  if (wanted <= resultWidth) return undefined
  return { width: wanted, marginRight: resultWidth - wanted }
}

const activeLabel = (job: JobView | undefined): string => (job === undefined ? ts('generating') : jobLine(job))

export function ResultStageView({ mode, scope, batch }: ResultStageProps & { batch: StageBatch }) {
  const { view, assets, request, job } = batch
  const [outer, box] = useBox()
  const [underRef, underHeight] = useHeight()
  const [lightbox, setLightbox] = useState<string | undefined>()
  const [focusId, setFocusId] = useState<string | undefined>()
  const [canceling, setCanceling] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const now = useNow(true, view.phase === 'active' ? 1000 : 30_000)
  const { ask, dialog } = useDeleteFlow(mode)

  const loaded = assets.filter((a): a is AssetRecord => a !== undefined)
  const video = loaded[0] !== undefined ? loaded[0].kind === 'video' : job !== undefined ? job.op === 'animate' || job.op === 'extend' || isVideoMode(mode) : isVideoMode(mode)
  const params = request?.params ?? loaded[0]?.params
  const ar = batchAspect(loaded, params, video ? 16 / 9 : 1)
  const total = Math.max(1, view.total, view.phase === 'loading' ? 1 : 0)
  // What sits under the result (meta line, one or two rows of actions) is measured, so it is never clipped at small window heights.
  const reserved = underHeight === undefined ? RESERVED_HEIGHT : Math.max(UNDER_MIN, underHeight + UNDER_GAP)
  const fit = fitTiles({ width: video ? Math.min(box.width, VIDEO_MAX_WIDTH) : box.width, height: Math.max(0, box.height - reserved), count: video ? 1 : total, ar, gap: TILE_GAP })
  const gridWidth = fit.cols * fit.tileW + (fit.cols - 1) * TILE_GAP
  const phase = view.phase

  const doCancel = async (): Promise<void> => {
    setCanceling(true)
    try { await Promise.all(view.active.map((j) => cancelJob(j.id))) } catch (error) { toast(errorMessage(error, ts('copyFailed')), 'error') } finally { setCanceling(false) }
  }
  const doRetry = async (failed: JobView): Promise<void> => {
    setRetrying(true)
    try { await retryJob(mode, failed.id) } catch (error) { toast(errorMessage(error, ts('copyFailed')), 'error') } finally { setRetrying(false) }
  }
  const open = (asset: AssetRecord): void => { setLightbox(asset.id) }

  let body: React.ReactNode
  let under: React.ReactNode = null
  let width = gridWidth

  if (phase === 'failed' || phase === 'canceled' || phase === 'attention') {
    const failed = view.problems[0] ?? view.jobs[0]
    width = Math.min(560, Math.max(320, box.width))
    body = (
      <div className="svs-error" role="alert" data-phase={phase}>
        <span className="svs-error-ic"><IconAlert size={22} /></span>
        <h3>{phase === 'canceled' ? ts('canceledTitle') : phase === 'attention' ? ts('attentionTitle') : ts('failedTitle')}</h3>
        <p>{phase === 'canceled' ? ts('canceledBody') : failed?.error?.message ?? ts('failedUnknown')}</p>
        <div className="svs-error-actions">
          {failed !== undefined && <Button size="sm" variant="outline" icon={<IconRetry size={14} />} disabled={retrying} onClick={() => { void doRetry(failed) }}>{retrying ? ts('retrying') : ts('retry')}</Button>}
          <Button size="sm" onClick={() => { setStage(mode, { jobIds: [], assetIds: [] }) }}>{ts('dismiss')}</Button>
        </div>
      </div>
    )
    under = <MetaLine assets={[]} job={failed} request={request} scope={scope} now={now} />
  } else if (phase === 'loading') {
    body = <SkeletonTile width={fit.tileW} height={fit.tileH} />
  } else if (video) {
    width = fit.tileW
    const first = loaded[0]
    if (phase === 'done' && first === undefined) {
      body = <SkeletonTile width={fit.tileW} height={fit.tileH} />
    } else if (phase === 'active' || first === undefined) {
      const active = view.active[0] ?? job
      body = active === undefined ? <SkeletonTile width={fit.tileW} height={fit.tileH} /> : <VideoGenerating job={active} width={fit.tileW} height={fit.tileH} now={now} canceling={canceling} onCancel={() => { void doCancel() }} />
      under = <MetaLine assets={loaded} job={active} request={request} scope={scope} now={now} generating />
    } else {
      body = <VideoPlayer asset={first} width={fit.tileW} height={fit.tileH} resolution={typeof params?.['resolution'] === 'string' ? params['resolution'] : undefined} onOpen={open} onDelete={(a) => { ask([a]) }} />
      under = (<><MetaLine assets={loaded} job={job} request={request} scope={scope} now={now} /><ResultActions mode={mode} assets={loaded} job={job} /></>)
    }
  } else {
    const cells: React.ReactNode[] = []
    for (let i = 0; i < total; i++) {
      const id = view.assetIds[i]
      const record = id === undefined ? undefined : assets[i]
      if (record !== undefined) cells.push(<ResultTile key={record.id} asset={record} index={i} total={total} width={fit.tileW} height={fit.tileH} large={total === 1} onOpen={open} onDelete={(a) => { ask([a]) }} onFocusTile={(a) => { setFocusId(a.id) }} active={loaded.length > 1 && focusId === record.id} />)
      else if (id !== undefined) cells.push(<SkeletonTile key={`s${String(i)}`} width={fit.tileW} height={fit.tileH} item />)
      else cells.push(<PendingTile key={`p${String(i)}`} index={i} width={fit.tileW} height={fit.tileH} progress={view.progress} label={ts('generating')} />)
    }
    body = <div className="svs-grid" data-count={total} data-cols={fit.cols} style={{ gridTemplateColumns: `repeat(${String(fit.cols)}, ${String(fit.tileW)}px)`, gap: TILE_GAP }} role="list" aria-label={ts('batchLabel', { n: total })}>{cells}</div>
    if (phase === 'active') {
      const eta = view.active[0] === undefined ? undefined : etaSeconds(view.active[0], now)
      const pct = view.progress === undefined ? undefined : Math.round(view.progress * 100)
      under = (
        <>
          <MetaLine assets={loaded} job={view.active[0] ?? job} request={request} scope={scope} now={now} total={total} generating />
          <div className="svs-progress" role="status">
            <span className="svs-progress-l">{activeLabel(view.active[0])}</span>
            <span className={`svs-gen-bar svs-progress-bar${pct === undefined ? ' is-indeterminate' : ''}`} role="progressbar" aria-label={ts('generating')} aria-valuemin={0} aria-valuemax={100} {...(pct === undefined ? {} : { 'aria-valuenow': pct })}><i style={pct === undefined ? undefined : { width: `${String(pct)}%` }} /></span>
            <span className="svs-progress-eta">{etaLabel(eta)}</span>
            <button type="button" className="svs-btn is-cancel" disabled={canceling} onClick={() => { void doCancel() }}>{canceling ? ts('canceling') : ts('cancel')}</button>
          </div>
        </>
      )
    } else {
      under = (
        <>
          <MetaLine assets={loaded} job={job} request={request} scope={scope} now={now} total={total} />
          {view.problems.length > 0 && view.problems[0] !== undefined && <p className="svs-note" role="alert">{view.problems[0].error?.message ?? ts('failedTitle')}</p>}
          <ResultActions mode={mode} assets={loaded} job={job} focusId={focusId} />
        </>
      )
    }
  }

  return (
    <div className="svs-stage" ref={outer} data-phase={phase} data-kind={video ? 'video' : 'image'}>
      <div className="svs-result" style={{ width }}>
        {body}
        {under !== null && <div className="svs-under" ref={underRef} style={underStyle(width, box.width)}>{under}</div>}
      </div>
      {lightbox !== undefined && <Lightbox mode={mode} assetIds={view.assetIds} startId={lightbox} onClose={() => { setLightbox(undefined) }} />}
      {dialog}
    </div>
  )
}

// Generating and failed states of a source view, built from the stage's pieces (same classes, same copy helpers): a progress row with ETA and Cancel
// under the stage, and a dismissable error banner with Retry. The picture stays on screen: nothing the user painted is lost.
import { useState } from 'react'
import { setStage, type MakeMode } from '../page/studio-store.js'
import type { JobView } from '../workbench/types.js'
import { IconAlert, IconRetry } from '../page/icons.js'
import { cancelJob, retryJob } from '../stage/actions.js'
import { etaLabel, etaSeconds, jobLine } from '../stage/batch.js'
import { useNow, type StageBatch } from '../stage/data.js'
import { ts } from '../stage/i18n.js'
import { errorMessage, toast } from '../stage/toast.js'
import { tm } from './i18n.js'

/** The progress row of a running job: label, bar, ETA, Cancel. */
export function ProgressRow({ batch }: { batch: StageBatch }) {
  const [canceling, setCanceling] = useState(false)
  const { view } = batch
  const now = useNow(view.phase === 'active', 1000)
  const job = view.active[0] ?? batch.job
  const pct = view.progress === undefined ? undefined : Math.round(view.progress * 100)
  const eta = job === undefined ? undefined : etaSeconds(job, now)
  const cancel = async (): Promise<void> => {
    setCanceling(true)
    try { await Promise.all(view.active.map((j) => cancelJob(j.id))) } catch (error) { toast(errorMessage(error, ts('copyFailed')), 'error') } finally { setCanceling(false) }
  }
  return (
    <div className="svs-progress svm-progress" role="status" data-progress="">
      <span className="svs-progress-l">{job === undefined ? tm('generating') : jobLine(job)}</span>
      <span className={`svs-gen-bar svs-progress-bar${pct === undefined ? ' is-indeterminate' : ''}`} role="progressbar" aria-label={tm('generating')} aria-valuemin={0} aria-valuemax={100} {...(pct === undefined ? {} : { 'aria-valuenow': pct })}><i style={pct === undefined ? undefined : { width: `${String(pct)}%` }} /></span>
      <span className="svs-progress-eta">{etaLabel(eta)}</span>
      <button type="button" className="svs-btn is-cancel" disabled={canceling} onClick={() => { void cancel() }}>{canceling ? ts('canceling') : ts('cancel')}</button>
    </div>
  )
}

/** A failed / canceled / needs-attention batch: the reason, Retry and Dismiss. */
export function FailureBanner({ mode, batch }: { mode: MakeMode; batch: StageBatch }) {
  const [retrying, setRetrying] = useState(false)
  const { view } = batch
  if (view.phase !== 'failed' && view.phase !== 'canceled' && view.phase !== 'attention') return null
  const failed: JobView | undefined = view.problems[0] ?? view.jobs[0]
  const title = view.phase === 'canceled' ? ts('canceledTitle') : view.phase === 'attention' ? ts('attentionTitle') : tm('failed')
  const body = view.phase === 'canceled' ? ts('canceledBody') : failed?.error?.message ?? tm('failedUnknown')
  const retry = async (): Promise<void> => {
    if (failed === undefined) return
    setRetrying(true)
    try { await retryJob(mode, failed.id) } catch (error) { toast(errorMessage(error, ts('copyFailed')), 'error') } finally { setRetrying(false) }
  }
  return (
    <div className="svm-banner" role="alert" data-phase={view.phase}>
      <span className="svm-banner-ic"><IconAlert size={18} /></span>
      <span className="svm-banner-t"><b>{title}</b> <span>{body}</span></span>
      {failed !== undefined && <button type="button" className="svs-btn is-outline" disabled={retrying} onClick={() => { void retry() }}><IconRetry size={14} /><span>{retrying ? ts('retrying') : tm('retry')}</span></button>}
      <button type="button" className="svs-btn" onClick={() => { setStage(mode, { jobIds: [], assetIds: [] }) }}><span>{tm('dismiss')}</span></button>
    </div>
  )
}

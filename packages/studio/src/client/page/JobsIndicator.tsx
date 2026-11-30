// Jobs indicator: idle "Jobs", busy spinner + "N running". The popover lists running / queued / needs-attention / recently finished jobs with
// progress, cancel (or retry), and a link to the result (puts it on the stage of its mode).
import { useMemo, useState } from 'react'
import { api, thumbUrl } from '../workbench/api.js'
import { usd, ago } from '../workbench/format.js'
import { dismissJobs, upsertJob, useLive } from '../workbench/live.js'
import type { JobView } from '../workbench/types.js'
import { Popover, useDisclosure } from '../../kit/index.js'
import { IconClose, IconJobs, IconRetry, IconSpinner } from './icons.js'
import { walkItems } from './arrow-walk.js'
import { pt } from './i18n.js'
import { groupJobs, jobStatus, jobTitle, runningCount, showJob } from './jobs-util.js'

function JobRow({ job, onShow, onError }: { job: JobView; onShow: (job: JobView) => void; onError: (message: string) => void }) {
  const active = job.state === 'queued' || job.state === 'submitting' || job.state === 'running' || job.state === 'finalizing'
  const retryable = job.state === 'failed' || job.state === 'canceled' || job.state === 'needs_attention'
  const pct = job.progress === undefined ? undefined : Math.round(job.progress * 100)
  const cost = job.state === 'succeeded' && job.costUsd !== undefined ? ` · ${usd(job.costUsd)}` : ''
  const shows = job.assetIds.length > 0
  const body = (
    <>
      {job.assetIds[0] === undefined ? <span className="sv-job-thumb sv-job-thumb--empty" aria-hidden="true" /> : <img className="sv-job-thumb" src={thumbUrl(job.assetIds[0], 80)} alt="" loading="lazy" />}
      <span className="sv-job-main">
        <span className="sv-job-t">{jobTitle(job)}</span>
        <span className={`sv-job-s${job.state === 'failed' || job.state === 'needs_attention' ? ' is-bad' : ''}`}>{jobStatus(job, ago(job.finishedAt ?? job.updatedAt))}{cost}</span>
        {job.state === 'running' && <span className={`sv-bar${pct === undefined ? ' is-indeterminate' : ''}`} role="progressbar" aria-label={jobTitle(job)} aria-valuemin={0} aria-valuemax={100} {...(pct === undefined ? {} : { 'aria-valuenow': pct })}><i style={pct === undefined ? undefined : { width: `${String(pct)}%` }} /></span>}
      </span>
    </>
  )
  const cancel = (): void => { void api.cancel(job.id).then((r) => { upsertJob(r.job) }, () => { onError(pt('jobCancelFailed')) }) }
  const retry = (): void => { void api.retry(job.id).then((r) => { upsertJob(r.job) }, () => { onError(pt('jobRetryFailed')) }) }
  return (
    <div className={`sv-job${active ? '' : ' is-done'}`} data-state={job.state}>
      {shows
        ? <button type="button" className="sv-job-body" title={pt('jobsShowResult')} onClick={() => { onShow(job) }}>{body}</button>
        : <div className="sv-job-body">{body}</div>}
      {active && <button type="button" className="sv-job-x" aria-label={`${pt('jobsCancel')}: ${jobTitle(job)}`} onClick={cancel}><IconClose size={14} /></button>}
      {retryable && <button type="button" className="sv-job-x" aria-label={`${pt('jobsRetry')}: ${jobTitle(job)}`} onClick={retry}><IconRetry size={14} /></button>}
    </div>
  )
}

export function JobsIndicator() {
  const { jobs } = useLive()
  const { open, setOpen, anchorRef, toggle } = useDisclosure()
  const [error, setError] = useState<string | undefined>()
  const groups = useMemo(() => groupJobs(jobs), [jobs])
  const running = runningCount(jobs)
  const busy = running > 0
  const empty = groups.attention.length + groups.running.length + groups.queued.length + groups.finished.length === 0
  const onOpenChange = (next: boolean): void => { setOpen(next); if (!next) setError(undefined) }
  const show = (job: JobView): void => { onOpenChange(false); showJob(job) }
  const rows = (list: JobView[]) => list.map((job) => <JobRow key={job.id} job={job} onShow={show} onError={setError} />)

  return (
    <span className="sv-anchor">
      <button
        ref={anchorRef as React.RefObject<HTMLButtonElement>}
        type="button"
        className={`sv-jobs${busy ? ' is-busy' : ''}${open ? ' is-open' : ''}`}
        data-studio-jobs=""
        onClick={toggle}
      >
        {busy ? <IconSpinner size={16} className="sv-spin" /> : <IconJobs size={16} />}
        <span className="sv-jobs-label">{busy ? pt('jobsRunning', { n: running }) : pt('jobs')}</span>
      </button>
      <Popover open={open} onOpenChange={onOpenChange} anchor={anchorRef} side="bottom" align="end" label={pt('jobs')} className="sv-pop sv-pop-jobs" onKeyDown={walkItems}>
        {empty && <p className="sv-pop-hint">{pt('jobsEmpty')}</p>}
        {groups.running.length > 0 && <><div className="sv-pop-head">{pt('jobsRunningHead', { n: groups.running.length })}</div>{rows(groups.running)}</>}
        {groups.queued.length > 0 && <><div className="sv-pop-head">{pt('jobsQueuedHead')}</div>{rows(groups.queued)}</>}
        {groups.attention.length > 0 && <><div className="sv-pop-head">{pt('jobsNeedsAttention')}</div>{rows(groups.attention)}</>}
        {groups.finished.length > 0 && (
          <>
            <div className="sv-pop-head sv-pop-head--row"><span>{pt('jobsFinishedHead')}</span><button type="button" className="sv-link" onClick={() => { dismissJobs(groups.finished.map((j) => j.id)) }}>{pt('jobsClearFinished')}</button></div>
            {rows(groups.finished)}
          </>
        )}
        {error !== undefined && <p className="sv-pop-hint is-bad" role="alert">{error}</p>}
      </Popover>
    </span>
  )
}

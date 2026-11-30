// Job presentation helpers for the jobs indicator: grouping, titles, and "show the result" (set the stage, switch the mode).
import { isActive, type JobView } from '../workbench/types.js'
import { labelOf, modelsStore } from '../workbench/live.js'
import { modeForOp, setMode, setStage, type MakeMode } from './studio-store.js'
import { pt } from './i18n.js'

const VIDEO_CAPS = ['t2v', 'i2v', 'v2v', 'extend', 'upscale-video', 'first-last-frame']
/** Image or video job: from the model catalogue when loaded, else from the operation. */
export function jobKind(job: Pick<JobView, 'op' | 'modelId'>): 'image' | 'video' {
  if (job.op === 'animate' || job.op === 'extend') return 'video'
  const model = modelsStore.get().models.find((m) => m.id === job.modelId)
  return model !== undefined && model.capabilities.some((c) => VIDEO_CAPS.includes(c)) ? 'video' : 'image'
}

export function jobMode(job: Pick<JobView, 'op' | 'modelId'>): MakeMode { return modeForOp(job.op, jobKind(job)) }

const OP_LABEL = { generate: undefined, edit: 'Edit', inpaint: 'Inpaint', upscale: 'Enhance', animate: 'Video', restyle: 'Restyle', extend: 'Extend' } as const
export function jobTitle(job: Pick<JobView, 'op' | 'modelId'>): string {
  const op = OP_LABEL[job.op] ?? (jobKind(job) === 'video' ? 'Video' : 'Image')
  return `${op} · ${labelOf(job.modelId)}`
}

export interface JobGroups { attention: JobView[]; running: JobView[]; queued: JobView[]; finished: JobView[] }
export function groupJobs(jobs: Readonly<Record<string, JobView>>, finishedLimit = 4): JobGroups {
  const all = Object.values(jobs).sort((a, b) => b.updatedAt - a.updatedAt)
  return {
    attention: all.filter((j) => j.state === 'needs_attention'),
    running: all.filter((j) => j.state === 'running' || j.state === 'submitting' || j.state === 'finalizing'),
    queued: all.filter((j) => j.state === 'queued'),
    finished: all.filter((j) => j.state === 'succeeded' || j.state === 'failed' || j.state === 'canceled').slice(0, finishedLimit),
  }
}
export const runningCount = (jobs: Readonly<Record<string, JobView>>): number => Object.values(jobs).filter((j) => isActive(j.state)).length

export function jobStatus(job: JobView, ago: string): string {
  const pct = job.progress === undefined ? undefined : Math.round(job.progress * 100)
  switch (job.state) {
    case 'queued': return pt('jobQueued')
    case 'submitting': return pt('jobSubmitting')
    case 'finalizing': return pt('jobFinalizing')
    case 'running': return job.message !== undefined && job.message !== '' ? job.message : `${pt('jobGenerating')}${pct === undefined ? '' : ` · ${String(pct)}%`}`
    case 'succeeded': return pt('jobDone', { ago })
    case 'failed': return job.error?.message ?? pt('jobFailed')
    case 'canceled': return pt('jobCanceled')
    case 'needs_attention': return job.error?.message ?? pt('jobAttention')
  }
}

/** The link to a finished job's result: show its batch on the matching mode's stage and switch to that mode. */
export function showJob(job: JobView): void {
  const mode = jobMode(job)
  setStage(mode, { jobIds: [job.id], assetIds: job.assetIds })
  setMode(mode)
}

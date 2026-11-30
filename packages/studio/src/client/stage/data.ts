// Data hooks of the stage: the batch on a mode's stage (store ids → live job state → asset records), job requests, asset records, a clock.
import { useEffect, useMemo, useState } from 'react'
import { ApiError, api } from '../workbench/api.js'
import { assetCache, cacheAssets } from '../workbench/gallery-data.js'
import { liveStore, upsertJob } from '../workbench/live.js'
import { createStore, useStore } from '../workbench/store.js'
import type { AssetRecord, JobView, OperationRequest } from '../workbench/types.js'
import { setStage, useStudio, getState, type MakeMode } from '../page/studio-store.js'
import { deriveBatch, pruneBatch, requestedCount, type BatchView } from './batch.js'

/* ---------------------------------- job requests (count, params, retry source) ---------------------------------- */

const requestStore = createStore<Record<string, OperationRequest>>({})
const requestInflight = new Set<string>()
/** A job id the host does not know (404): drop it from the stage instead of waiting forever. */
const goneJobs = createStore<ReadonlySet<string>>(new Set())

export function seedRequest(jobId: string, request: OperationRequest): void { requestStore.set((s) => ({ ...s, [jobId]: request })) }

/** Fetch (once) and return the stored request of a job. Resolves undefined when the job is unknown. */
export async function loadRequest(jobId: string): Promise<OperationRequest | undefined> {
  const known = requestStore.get()[jobId]
  if (known !== undefined) return known
  try {
    const { job, request } = await api.job(jobId)
    seedRequest(jobId, request)
    if (liveStore.get().jobs[jobId] === undefined) upsertJob(job)
    return request
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) goneJobs.set((s) => new Set([...s, jobId]))
    return undefined
  }
}

function useRequests(ids: readonly string[]): Readonly<Record<string, OperationRequest>> {
  const requests = useStore(requestStore, (s) => s)
  const key = ids.join(',')
  useEffect(() => {
    for (const id of ids) {
      if (requests[id] !== undefined || requestInflight.has(id)) continue
      requestInflight.add(id)
      void loadRequest(id).finally(() => { requestInflight.delete(id) })
    }
  }, [key, requests]) // eslint-disable-line react-hooks/exhaustive-deps
  return requests
}

/* ---------------------------------- asset records ---------------------------------- */

const assetInflight = new Set<string>()
const goneAssets = createStore<ReadonlySet<string>>(new Set())

/** Records for `ids` from the shared cache, fetching the ones not cached yet. Entries stay in order; unknown/pending ones are undefined. */
export function useAssetRecords(ids: readonly string[]): { assets: (AssetRecord | undefined)[]; gone: ReadonlySet<string> } {
  const cache = useStore(assetCache, (s) => s)
  const gone = useStore(goneAssets, (s) => s)
  const key = ids.join(',')
  useEffect(() => {
    for (const id of ids) {
      if (cache[id] !== undefined || gone.has(id) || assetInflight.has(id)) continue
      assetInflight.add(id)
      api.asset(id)
        .then((r) => { cacheAssets([r.asset]) }, (error: unknown) => { if (error instanceof ApiError && error.status === 404) goneAssets.set((s) => new Set([...s, id])) })
        .finally(() => { assetInflight.delete(id) })
    }
  }, [key, cache, gone]) // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => ({ assets: ids.map((id) => cache[id]), gone }), [key, cache, gone]) // eslint-disable-line react-hooks/exhaustive-deps
}

/* ---------------------------------- the batch ---------------------------------- */

export interface StageBatch {
  view: BatchView
  /** Records of the finished assets, in display order (deleted ones removed; not-yet-loaded ones are undefined). */
  assets: (AssetRecord | undefined)[]
  /** The request of the first job on the stage (params, prompt, model), when known. */
  request: OperationRequest | undefined
  /** The job the batch was made by (first on the stage), when known. */
  job: JobView | undefined
  requests: Readonly<Record<string, OperationRequest>>
}

const sameIds = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((id, i) => id === b[i])

export function useBatch(mode: MakeMode): StageBatch {
  const stage = useStudio((s) => s.stage[mode])
  const jobs = useStore(liveStore, (s) => s.jobs)
  const gone = useStore(goneJobs, (s) => s)
  const requests = useRequests(stage.jobIds)
  const counts = useMemo(() => Object.fromEntries(stage.jobIds.map((id) => [id, requestedCount(requests[id]?.params)])), [stage.jobIds, requests])
  // Jobs the host does not know are dropped from the stage (a stale id after a reset) rather than showing a spinner forever.
  const jobIds = useMemo(() => stage.jobIds.filter((id) => !gone.has(id)), [stage.jobIds, gone])
  const view = useMemo(() => deriveBatch({ jobIds, assetIds: stage.assetIds, jobs, counts }), [jobIds, stage.assetIds, jobs, counts])
  const { assets: loaded, gone: goneAssetIds } = useAssetRecords(view.assetIds)
  const removed = useMemo(() => {
    const out = new Set(goneAssetIds)
    view.assetIds.forEach((id, i) => { if (loaded[i]?.deletedAt !== undefined) out.add(id) })
    return out
  }, [view, loaded, goneAssetIds])
  const pruned = useMemo(() => pruneBatch(view, removed), [view, removed])
  const assets = useMemo(() => view.assetIds.map((id, i) => ({ id, record: loaded[i] })).filter((e) => !removed.has(e.id)).map((e) => e.record), [view, loaded, removed])

  // Keep the store in step: a settled batch's finished assets are what the rail and persistence see; unknown ids fall away.
  useEffect(() => {
    const current = getState().stage[mode]
    const settled = pruned.phase === 'done' || pruned.phase === 'empty'
    const wantAssets = settled ? pruned.assetIds : current.assetIds.filter((id) => !removed.has(id))
    if (!sameIds(current.jobIds, jobIds) || !sameIds(current.assetIds, wantAssets)) setStage(mode, { jobIds, assetIds: wantAssets })
  }, [mode, jobIds, pruned, removed])

  const job = pruned.jobs[0]
  return { view: pruned, assets, request: job === undefined ? undefined : requests[job.id], job, requests }
}

/* ---------------------------------- clock ---------------------------------- */

/** `Date.now()` re-read every `ms` while `enabled` and the page is visible (no timer otherwise). */
export function useNow(enabled: boolean, ms: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled) return
    setNow(Date.now())
    const timer = setInterval(() => { if (typeof document === 'undefined' || !document.hidden) setNow(Date.now()) }, ms)
    return () => { clearInterval(timer) }
  }, [enabled, ms])
  return now
}

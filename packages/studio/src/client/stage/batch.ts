// Pure helpers of the stage: batch state machine, tile fitting, aspect parsing, ETA, scope → asset query. No React, no network.
import { modeForOp, type MakeMode, type Scope } from '../page/studio-store.js'
import { isActive, type AssetQuery, type AssetRecord, type JobView } from '../workbench/types.js'
import { ts } from './i18n.js'

/* ---------------------------------- batch state machine ---------------------------------- */

/** `empty`: nothing on the stage · `loading`: ids known, records not yet · `active`: a job is still running/queued (partial results may show)
 *  · `done`: assets to show · `failed` / `canceled` / `attention`: no assets and the job ended that way. */
export type BatchPhase = 'empty' | 'loading' | 'active' | 'done' | 'failed' | 'canceled' | 'attention'

export interface BatchInput {
  jobIds: readonly string[]
  assetIds: readonly string[]
  jobs: Readonly<Record<string, JobView | undefined>>
  /** How many results each job was asked for (from its request); missing = 1. */
  counts?: Readonly<Record<string, number>>
}

export interface BatchView {
  phase: BatchPhase
  jobs: JobView[]
  /** Finished (or partially arrived) asset ids, in display order. */
  assetIds: string[]
  /** Active jobs (queued, starting, running, finishing). */
  active: JobView[]
  /** Tiles to draw: finished assets plus placeholders still to come. */
  total: number
  /** Mean progress of the active jobs (0..1), undefined when none reports it. */
  progress?: number
  /** Jobs that ended badly (also when other results are on the stage). */
  problems: JobView[]
}

const unique = (ids: readonly string[]): string[] => [...new Set(ids)]

export function deriveBatch(input: BatchInput): BatchView {
  const jobs = input.jobIds.map((id) => input.jobs[id]).filter((j): j is JobView => j !== undefined)
  const unknown = input.jobIds.length - jobs.length
  const assetIds = unique([...jobs.flatMap((j) => j.assetIds), ...input.assetIds])
  const active = jobs.filter((j) => isActive(j.state))
  const problems = jobs.filter((j) => j.state === 'failed' || j.state === 'needs_attention')
  const pending = active.reduce((sum, j) => sum + Math.max(0, Math.max(1, input.counts?.[j.id] ?? 1) - j.assetIds.length), 0)
  const reported = active.map((j) => j.progress).filter((p): p is number => p !== undefined)
  const base = { jobs, assetIds, active, problems, total: assetIds.length + pending }
  const progress = reported.length === 0 ? undefined : reported.reduce((a, b) => a + b, 0) / reported.length
  const withProgress = progress === undefined ? base : { ...base, progress }
  if (active.length > 0) return { ...withProgress, phase: 'active' }
  if (assetIds.length > 0) return { ...base, phase: 'done' }
  if (jobs.some((j) => j.state === 'needs_attention')) return { ...base, phase: 'attention' }
  if (jobs.some((j) => j.state === 'failed')) return { ...base, phase: 'failed' }
  if (jobs.length > 0 && jobs.every((j) => j.state === 'canceled')) return { ...base, phase: 'canceled' }
  if (unknown > 0) return { ...base, phase: 'loading' }
  // Jobs that succeeded without any asset left (all deleted), or nothing at all.
  return { ...base, phase: 'empty' }
}

/** The batch without assets that turned out deleted or gone (a settled batch with none left is `empty`). */
export function pruneBatch(view: BatchView, removed: ReadonlySet<string>): BatchView {
  const assetIds = view.assetIds.filter((id) => !removed.has(id))
  if (assetIds.length === view.assetIds.length) return view
  const next: BatchView = { ...view, assetIds, total: Math.max(assetIds.length, view.total - (view.assetIds.length - assetIds.length)) }
  return next.phase === 'done' && assetIds.length === 0 ? { ...next, phase: 'empty' } : next
}

/** Short status of a job for the progress row. */
export function jobLine(job: Pick<JobView, 'state' | 'progress' | 'message'>): string {
  switch (job.state) {
    case 'queued': return ts('queued')
    case 'submitting': return ts('starting')
    case 'finalizing': return ts('finishing')
    default: return job.progress === undefined ? ts('generating') : ts('generatingPct', { pct: Math.round(job.progress * 100) })
  }
}

/** Seconds left from progress and elapsed time; undefined until the job reports enough progress to extrapolate. */
export function etaSeconds(job: Pick<JobView, 'progress' | 'startedAt' | 'createdAt' | 'state'>, now: number): number | undefined {
  const p = job.progress
  if (p === undefined || p < 0.03 || p >= 1) return undefined
  const started = job.startedAt ?? job.createdAt
  const elapsed = Math.max(0, now - started) / 1000
  if (elapsed < 1) return undefined
  return Math.max(1, Math.round((elapsed * (1 - p)) / p))
}
/** "about 20 s left" / "about 2 min left"; the "head" form is the big headline of the video card. */
export function etaLabel(seconds: number | undefined, head = false): string {
  if (seconds === undefined) return head ? ts('etaHeadUnknown') : ts('etaUnknown')
  if (seconds < 90) return ts(head ? 'etaHeadSeconds' : 'etaSeconds', { n: Math.max(5, Math.round(seconds / 5) * 5) })
  return ts(head ? 'etaHeadMinutes' : 'etaMinutes', { n: Math.max(2, Math.round(seconds / 60)) })
}

/* ---------------------------------- geometry ---------------------------------- */

export interface TileFit { cols: number; rows: number; tileW: number; tileH: number }
export const TILE_GAP = 12
export const MIN_TILE = 96

/** Grid shape by count: 1 single large, 2 side by side, 3-4 two by two (approved), more: three columns. */
export function gridShape(count: number): { cols: number; rows: number } {
  const n = Math.max(1, count)
  const cols = n === 1 ? 1 : n <= 4 ? 2 : 3
  return { cols, rows: Math.ceil(n / cols) }
}

/** Largest tiles of aspect ratio `ar` (w/h) that fit a `width` × `height` box without scrolling. */
export function fitTiles(box: { width: number; height: number; count: number; ar: number; gap?: number }): TileFit {
  const gap = box.gap ?? TILE_GAP
  const { cols, rows } = gridShape(box.count)
  const ar = box.ar > 0 && Number.isFinite(box.ar) ? box.ar : 1
  const byHeight = (box.height - gap * (rows - 1)) / rows
  const byWidth = (box.width - gap * (cols - 1)) / cols / ar
  const tileH = Math.max(MIN_TILE / ar, Math.floor(Math.min(byHeight, byWidth)))
  return { cols, rows, tileW: Math.floor(tileH * ar), tileH }
}

/* ---------------------------------- aspect ---------------------------------- */

const KNOWN_RATIOS: readonly (readonly [number, number])[] = [[1, 1], [3, 2], [2, 3], [4, 3], [3, 4], [16, 9], [9, 16], [4, 5], [5, 4], [21, 9], [3, 1], [1, 3]]

/** "3:2", "16:9", "1536x1024", "1536×1024" → w/h. `auto`, empty and nonsense → undefined. */
export function parseAspect(value: unknown): number | undefined {
  if (typeof value === 'number') return value > 0 && Number.isFinite(value) ? value : undefined
  if (typeof value !== 'string') return undefined
  const m = /^\s*(\d+(?:\.\d+)?)\s*[:x×/]\s*(\d+(?:\.\d+)?)\s*$/i.exec(value)
  if (m === null) return undefined
  const w = Number(m[1]); const h = Number(m[2])
  return w > 0 && h > 0 ? w / h : undefined
}

/** "3:2" for pixel sizes close to a common ratio, else the reduced-ish ratio to one decimal. */
export function ratioLabel(width: number, height: number): string {
  const ar = width / height
  let best: readonly [number, number] | undefined
  let bestError = Infinity
  for (const known of KNOWN_RATIOS) { const error = Math.abs(known[0] / known[1] - ar) / ar; if (error < bestError) { best = known; bestError = error } }
  if (best !== undefined && bestError < 0.025) return `${String(best[0])}:${String(best[1])}`
  return ar >= 1 ? `${(Math.round(ar * 10) / 10).toString()}:1` : `1:${(Math.round((1 / ar) * 10) / 10).toString()}`
}

/** The aspect ratio the tiles of a batch are drawn at: the first asset's pixels, else the request's aspect/size param, else a default. */
export function batchAspect(assets: readonly (Pick<AssetRecord, 'width' | 'height'> | undefined)[], params: Readonly<Record<string, unknown>> | undefined, fallback: number): number {
  for (const a of assets) if (a?.width !== undefined && a.height !== undefined && a.height > 0) return a.width / a.height
  if (params !== undefined) for (const key of ['aspect_ratio', 'aspectRatio', 'aspect', 'size']) { const ar = parseAspect(params[key]); if (ar !== undefined) return ar }
  return fallback
}

/** How many results a request asks for (`n`, `num_images`, `count`). */
export function requestedCount(params: Readonly<Record<string, unknown>> | undefined): number {
  for (const key of ['n', 'num_images', 'count']) { const v = params?.[key]; if (typeof v === 'number' && Number.isFinite(v) && v >= 1) return Math.min(12, Math.floor(v)) }
  return 1
}

/* ---------------------------------- scope + mode ---------------------------------- */

/** The asset filter that matches "this scope": the session, else "No session", else the workspace, else everything. */
export function scopeQuery(scope: Scope): AssetQuery {
  if (scope.sessionId !== undefined) return { session: scope.sessionId }
  if (scope.source === 'picked') return { noSession: true }
  if (scope.workspaceRoot !== undefined) return { workspace: scope.workspaceRoot }
  return {}
}

/** Which mode's stage an asset belongs on: by the operation that made it. Imports are not results. */
export function assetMode(asset: Pick<AssetRecord, 'op' | 'kind'>): MakeMode { return modeForOp(asset.op, asset.kind) }
export const isResultFor = (asset: Pick<AssetRecord, 'op' | 'kind' | 'source' | 'deletedAt'>, mode: MakeMode): boolean =>
  asset.deletedAt === undefined && asset.source !== 'import' && assetMode(asset) === mode

/* ---------------------------------- time ---------------------------------- */

export function agoLabel(ms: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - ms) / 1000))
  if (seconds < 45) return ts('justNow')
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return ts('ago', { t: `${String(Math.max(1, minutes))} min` })
  const hours = Math.round(minutes / 60)
  if (hours < 24) return ts('ago', { t: `${String(hours)} h` })
  return ts('ago', { t: `${String(Math.round(hours / 24))} d` })
}

export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  return `${String(Math.floor(total / 60))}:${String(total % 60).padStart(2, '0')}`
}

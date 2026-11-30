// Stage actions as plain functions (no React): clipboard, downloads, favourite, delete, variations, "send to". Components call these; tests stub fetch.
import { api, fileUrl } from '../workbench/api.js'
import { cacheAssets, patchCached, toggleFavorite } from '../workbench/gallery-data.js'
import { upsertJob } from '../workbench/live.js'
import type { AssetRecord, OperationRequest } from '../workbench/types.js'
import { getState, sendTo, setStage, updateDraft, type MakeMode } from '../page/studio-store.js'
import { loadRequest, seedRequest } from './data.js'
import { ts } from './i18n.js'

/* ---------------------------------- clipboard + download ---------------------------------- */

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard !== undefined) { await navigator.clipboard.writeText(text); return true }
  } catch { /* fall through to the legacy path */ }
  try {
    const area = document.createElement('textarea')
    area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0'
    document.body.appendChild(area); area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch { return false }
}

/** Copy the image itself (PNG) when the browser allows it, else its address. */
export async function copyImage(asset: AssetRecord): Promise<boolean> {
  try {
    const Item = (globalThis as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem
    if (Item !== undefined && navigator.clipboard?.write !== undefined) {
      const response = await fetch(fileUrl(asset.id), { credentials: 'same-origin' })
      const blob = await response.blob()
      const png = blob.type === 'image/png' ? blob : await toPng(blob)
      await navigator.clipboard.write([new Item({ 'image/png': png })])
      return true
    }
  } catch { /* fall back to the address */ }
  return copyText(new URL(fileUrl(asset.id), location.href).toString())
}

async function toPng(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width; canvas.height = bitmap.height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
  return new Promise<Blob>((resolve, reject) => { canvas.toBlob((b) => { if (b === null) reject(new Error('png')); else resolve(b) }, 'image/png') })
}

export const fileName = (asset: Pick<AssetRecord, 'id' | 'ext'>): string => `${asset.id}.${asset.ext}`

function clickDownload(href: string, name: string): void {
  const a = document.createElement('a')
  a.href = href; a.download = name; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); a.remove()
}

export function downloadAsset(asset: Pick<AssetRecord, 'id' | 'ext'>): void { clickDownload(fileUrl(asset.id), fileName(asset)) }

/** One file downloads directly; several go through the host's ZIP route. */
export async function downloadAll(assets: readonly Pick<AssetRecord, 'id' | 'ext'>[]): Promise<void> {
  if (assets.length === 0) return
  if (assets.length === 1) { downloadAsset(assets[0]!); return }
  const blob = await api.zipBlob(assets.map((a) => a.id))
  const url = URL.createObjectURL(blob)
  try { clickDownload(url, 'studio-results.zip') } finally { setTimeout(() => { URL.revokeObjectURL(url) }, 10_000) }
}

/* ---------------------------------- favourite + delete ---------------------------------- */

/** Optimistic: flips at once, rolls back when the host refuses. */
export function toggleFav(asset: AssetRecord): Promise<void> {
  return toggleFavorite(asset, (id, patch) => { patchCached(id, patch) })
}

/** Delete assets and take them off the stage. Resolves with the ids that could not be deleted. */
export async function deleteAssets(mode: MakeMode, ids: readonly string[]): Promise<string[]> {
  const failed: string[] = []
  for (const id of ids) {
    try { await api.deleteAsset(id); patchCached(id, { deletedAt: Date.now() }) } catch { failed.push(id) }
  }
  const gone = new Set(ids.filter((id) => !failed.includes(id)))
  if (gone.size > 0) {
    const stage = getState().stage[mode]
    setStage(mode, { assetIds: stage.assetIds.filter((id) => !gone.has(id)) })
  }
  return failed
}

/* ---------------------------------- variations ---------------------------------- */

/** The request a batch was made with: the job's stored request. */
export async function requestFor(jobId: string | undefined): Promise<OperationRequest | undefined> {
  return jobId === undefined ? undefined : loadRequest(jobId)
}

/** Resubmit the same request (fresh seed) in the current scope, and put the new job on the stage. Resolves the new job id. */
export async function startVariation(mode: MakeMode, jobId: string | undefined): Promise<string | undefined> {
  const request = await requestFor(jobId)
  if (request === undefined) return undefined
  const params = { ...request.params }
  delete params['seed']
  const scope = getState().scope
  const body = {
    op: request.op, modelId: request.modelId, inputs: request.inputs, params,
    ...(request.prompt === undefined ? {} : { prompt: request.prompt }),
    ...(request.negativePrompt === undefined ? {} : { negativePrompt: request.negativePrompt }),
    ...(request.tags === undefined ? {} : { tags: request.tags }),
    ...(scope.source !== 'none' && scope.sessionId !== undefined ? { sessionId: scope.sessionId } : {}),
  }
  const { job } = await api.submit(body)
  upsertJob(job)
  seedRequest(job.id, { ...request, params })
  setStage(mode, { jobIds: [job.id], assetIds: [] })
  return job.id
}

export async function cancelJob(id: string): Promise<void> { upsertJob((await api.cancel(id)).job) }
export async function retryJob(mode: MakeMode, id: string): Promise<void> {
  const { job } = await api.retry(id)
  upsertJob(job)
  const request = await loadRequest(id)
  if (request !== undefined) seedRequest(job.id, request)
  setStage(mode, { jobIds: [job.id], assetIds: [] })
}

/* ---------------------------------- send to ---------------------------------- */

export type SendTarget = 'video' | 'edit' | 'enhance' | 'restyle' | 'extend' | 'reference'

/** Which targets an asset can be sent to, in display order (images: Video / Edit / Enhance; videos: Restyle / Extend / Enhance). */
export function sendTargets(kind: AssetRecord['kind']): SendTarget[] { return kind === 'video' ? ['restyle', 'extend', 'enhance'] : ['video', 'edit', 'enhance'] }

/** Put an asset into the target mode's input slot (with the right role) and switch to that mode. */
export function sendAssetTo(target: SendTarget, asset: Pick<AssetRecord, 'id' | 'kind' | 'prompt'>): void {
  const prompt = asset.prompt
  switch (target) {
    case 'video':
      sendTo('video', [asset.id], 'startFrame')
      if (prompt !== undefined && getState().drafts.video.prompt === '') updateDraft('video', { prompt })
      return
    case 'edit': sendTo('edit', [asset.id], 'source'); return
    case 'restyle': sendTo('restyle', [asset.id], 'video'); return
    case 'enhance': sendTo('enhance', [asset.id], asset.kind === 'video' ? 'video' : 'source'); return
    case 'reference': sendTo('image', [asset.id], 'reference'); return
    case 'extend':
      sendTo('video', [asset.id], 'video')
      updateDraft('video', { op: 'extend', ...(prompt !== undefined && getState().drafts.video.prompt === '' ? { prompt } : {}) })
  }
}

export const sendLabel = (target: SendTarget): string => ts(target === 'video' ? 'toVideo' : target === 'edit' ? 'toEdit' : target === 'enhance' ? 'toEnhance' : target === 'restyle' ? 'toRestyle' : target === 'extend' ? 'extend' : 'useAsReference')

/** Make sure fetched records are in the shared cache (rail, lightbox and the stage share it). */
export const remember = (items: readonly AssetRecord[]): void => { cacheAssets(items) }

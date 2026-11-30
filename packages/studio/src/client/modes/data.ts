// Data of the Edit / Enhance / Restyle views: which asset is the mode's source, setting it (upload, pick, paste, "continue from"), and the
// versions of that source from the lineage graph.
import { useEffect, useMemo, useState } from 'react'
import { api } from '../workbench/api.js'
import { assetCache, cacheAssets } from '../workbench/gallery-data.js'
import { liveStore, onAsset } from '../workbench/live.js'
import { useStore } from '../workbench/store.js'
import { isActive, type AssetRecord } from '../workbench/types.js'
import { getState, setStage, updateDraft, useStudio, type InputRole, type ModeDraft } from '../page/studio-store.js'
import { isResultFor } from '../stage/batch.js'
import { useBatch, type StageBatch } from '../stage/data.js'
import { computeVersions, type Lineage, type VersionList } from './versions.js'

export type SourceMode = 'edit' | 'enhance' | 'restyle'

/** Roles that hold the source of each mode (Enhance takes an image as `source` and a video as `video`). */
export const SOURCE_ROLES: Readonly<Record<SourceMode, readonly InputRole[]>> = { edit: ['source'], enhance: ['source', 'video'], restyle: ['video'] }
export const SOURCE_ACCEPTS: Readonly<Record<SourceMode, 'image' | 'video' | 'media'>> = { edit: 'image', enhance: 'media', restyle: 'video' }
/** Roles an input of `kind` lands in for a mode. */
export const roleOf = (mode: SourceMode, kind: AssetRecord['kind']): InputRole => (mode === 'edit' ? 'source' : mode === 'restyle' ? 'video' : kind === 'video' ? 'video' : 'source')
export const accepts = (mode: SourceMode, asset: Pick<AssetRecord, 'kind'>): boolean => SOURCE_ACCEPTS[mode] === 'media' || SOURCE_ACCEPTS[mode] === asset.kind

export const sourceIdOf = (draft: Pick<ModeDraft, 'inputs'>, mode: SourceMode): string | undefined => draft.inputs.find((i) => SOURCE_ROLES[mode].includes(i.role))?.assetId

/** The id and record of the mode's source input (the record is undefined until the shared cache has it). */
export function useModeSource(mode: SourceMode): { id: string | undefined; asset: AssetRecord | undefined } {
  const id = useStudio((s) => sourceIdOf(s.drafts[mode], mode))
  const cache = useStore(assetCache, (s) => s)
  useEffect(() => {
    if (id === undefined || assetCache.get()[id] !== undefined) return
    api.asset(id).then((r) => { cacheAssets([r.asset]) }, () => undefined)
  }, [id])
  return { id, asset: id === undefined ? undefined : cache[id] }
}

/**
 * Make `asset` the source of the mode: replaces the source input (and drops any mask: it belonged to the old picture).
 * Plain draft update: the mode stays where it is.
 */
export function setSourceInput(mode: SourceMode, asset: Pick<AssetRecord, 'id' | 'kind'>, options: { keepStage?: boolean } = {}): void {
  // A new picture starts a new session of the view: the previous batch no longer describes it.
  if (options.keepStage !== true) setStage(mode, { jobIds: [], assetIds: [] })
  const draft = getState().drafts[mode]
  const roles = SOURCE_ROLES[mode]
  const inputs = draft.inputs.filter((i) => !roles.includes(i.role) && i.role !== 'mask')
  updateDraft(mode, { inputs: [...inputs, { role: roleOf(mode, asset.kind), assetId: asset.id }] })
}

export function clearSourceInput(mode: SourceMode): void {
  const draft = getState().drafts[mode]
  updateDraft(mode, { inputs: draft.inputs.filter((i) => !SOURCE_ROLES[mode].includes(i.role) && i.role !== 'mask') })
}

export function setMaskInput(mode: SourceMode, assetId: string | undefined): void {
  const draft = getState().drafts[mode]
  const rest = draft.inputs.filter((i) => i.role !== 'mask')
  if (assetId === undefined && rest.length === draft.inputs.length) return
  updateDraft(mode, { inputs: assetId === undefined ? rest : [...rest, { role: 'mask', assetId }] })
}

/** Upload files as the source (the first usable one). Resolves the asset, or throws the host's error. */
export async function importSource(mode: SourceMode, files: readonly File[]): Promise<AssetRecord | undefined> {
  const file = files.find((f) => (f.type.startsWith('image/') && SOURCE_ACCEPTS[mode] !== 'video') || (f.type.startsWith('video/') && SOURCE_ACCEPTS[mode] !== 'image'))
  if (file === undefined) return undefined
  const asset = await api.importFile(file, { title: file.name.replace(/\.[^.]+$/, '') })
  cacheAssets([asset])
  setSourceInput(mode, asset)
  return asset
}

/* ---------------------------------- versions ---------------------------------- */

/** Lineage of `sourceId`, refetched when a result of the mode is announced. */
export function useLineage(mode: SourceMode, sourceId: string | undefined, stageIds: readonly string[]): Lineage | undefined {
  const [lineage, setLineage] = useState<{ id: string; data: Lineage } | undefined>()
  const [tick, setTick] = useState(0)
  useEffect(() => onAsset((asset) => { if (isResultFor(asset, mode)) setTick((t) => t + 1) }), [mode])
  const key = stageIds.join(',')
  useEffect(() => {
    if (sourceId === undefined) { setLineage(undefined); return }
    let live = true
    const timer = setTimeout(() => {
      api.lineage(sourceId).then((data) => { if (!live) return; cacheAssets(data.nodes); setLineage({ id: sourceId, data }) }, () => undefined)
    }, tick === 0 ? 0 : 250)
    return () => { live = false; clearTimeout(timer) }
  }, [sourceId, tick, key])
  return lineage !== undefined && lineage.id === sourceId ? lineage.data : undefined
}

export function useVersions(mode: SourceMode, sourceId: string | undefined, stageIds: readonly string[]): VersionList {
  const lineage = useLineage(mode, sourceId, stageIds)
  const cache = useStore(assetCache, (s) => s)
  return useMemo(() => {
    const list = computeVersions(mode, sourceId, lineage, stageIds.map((id) => cache[id]))
    // Pick up cache updates (a deleted version disappears) without refetching.
    const live = (a: AssetRecord): AssetRecord => cache[a.id] ?? a
    const versions = list.versions.map(live).filter((a) => a.deletedAt === undefined)
    const root = list.root === undefined ? (sourceId === undefined ? undefined : cache[sourceId]) : live(list.root)
    return { root, versions }
  }, [mode, sourceId, lineage, stageIds, cache])
}

/**
 * The stage of a source view: the batch the prompt box started, the versions of the source, and which version is on show. A finished
 * result becomes the one on show (when it belongs to this source); the user can pick any other. `fallback` is what shows when nothing was picked:
 * the source (Edit) or the newest result (Enhance, Restyle).
 */
export interface StageVersions extends VersionList {
  batch: StageBatch
  shownId: string | undefined
  shown: AssetRecord | undefined
  pick: (id: string | undefined) => void
}
export function useStageVersions(mode: SourceMode, originId: string | undefined, fallback: 'source' | 'latest'): StageVersions {
  const batch = useBatch(mode)
  const stageIds = batch.view.assetIds
  const list = useVersions(mode, originId, stageIds)
  const [picked, setPicked] = useState<string | undefined>()
  const staged = batch.view.phase === 'done' ? stageIds[0] : undefined
  const stagedHere = staged !== undefined && list.versions.some((v) => v.id === staged)
  useEffect(() => { setPicked(undefined) }, [originId])
  useEffect(() => { if (stagedHere) setPicked(staged) }, [stagedHere, staged])
  const all = useMemo(() => (list.root === undefined ? list.versions : [list.root, ...list.versions]), [list])
  const latest = list.versions[list.versions.length - 1]
  const own = all.find((a) => a.id === originId)
  const shown = all.find((a) => a.id === picked) ?? (fallback === 'latest' ? latest ?? list.root : own ?? list.root)
  return { ...list, batch, shownId: shown?.id, shown, pick: setPicked }
}

/**
 * Edit stores each saved mask / grown canvas as an asset the moment it exists. While one edit session is open the earlier ones are
 * superseded, so they are soft-deleted again (hidden at once, purged by the host after 30 days) unless something was made from them.
 * Nothing is discarded while a job runs (its inputs may not have a result yet). Failures are ignored: an orphan is only clutter.
 */
export async function discardUnused(ids: readonly string[]): Promise<void> {
  if (ids.length === 0 || Object.values(liveStore.get().jobs).some((job) => isActive(job.state))) return
  for (const id of ids) {
    try {
      const { children } = await api.asset(id)
      if (children.length === 0) await api.deleteAsset(id)
    } catch { /* keep it */ }
  }
}

// "Send to Edit / Video / Enhance / Restyle / reference": which input role an asset takes in each mode. Pure (planSend) plus the store call (sendAssets).
import type { AssetRecord } from '../workbench/types.js'
import { sendTo, type InputRole, type MakeMode } from '../page/studio-store.js'

export type SendTarget = 'edit' | 'video' | 'enhance' | 'restyle' | 'reference'
export interface SendStep { mode: MakeMode; role: InputRole; assetIds: string[] }

type Kinds = Pick<AssetRecord, 'id' | 'kind'>

/** Can this asset go to that target at all (a video is not an edit source, an image cannot be restyled as a video)? */
export function canSend(target: SendTarget, asset: Pick<AssetRecord, 'kind'>): boolean {
  switch (target) {
    case 'edit': case 'reference': return asset.kind === 'image'
    case 'restyle': return asset.kind === 'video'
    default: return true
  }
}

/**
 * What to put where. Single-slot roles take the first usable asset (two images fill Start + End frame of Video); `reference` takes them all.
 * Enhance and Video take a video as their `video` input and an image as `source` / `startFrame`.
 */
export function planSend(target: SendTarget, assets: readonly Kinds[]): SendStep[] {
  const usable = assets.filter((a) => canSend(target, a))
  const images = usable.filter((a) => a.kind === 'image')
  const videos = usable.filter((a) => a.kind === 'video')
  switch (target) {
    case 'edit': return images.length === 0 ? [] : [{ mode: 'edit', role: 'source', assetIds: [images[0]!.id] }]
    case 'restyle': return videos.length === 0 ? [] : [{ mode: 'restyle', role: 'video', assetIds: [videos[0]!.id] }]
    case 'reference': return images.length === 0 ? [] : [{ mode: 'image', role: 'reference', assetIds: images.map((a) => a.id) }]
    case 'enhance': {
      const first = usable[0]
      return first === undefined ? [] : [{ mode: 'enhance', role: first.kind === 'video' ? 'video' : 'source', assetIds: [first.id] }]
    }
    case 'video': {
      if (images.length > 0) {
        const steps: SendStep[] = [{ mode: 'video', role: 'startFrame', assetIds: [images[0]!.id] }]
        if (images[1] !== undefined) steps.push({ mode: 'video', role: 'endFrame', assetIds: [images[1].id] })
        return steps
      }
      return videos.length === 0 ? [] : [{ mode: 'video', role: 'video', assetIds: [videos[0]!.id] }]
    }
  }
}

/** Apply the plan to the page store (the last step's mode wins, which is the right one: Video lands on Video). Returns whether anything was sent. */
export function sendAssets(target: SendTarget, assets: readonly Kinds[]): boolean {
  const steps = planSend(target, assets)
  for (const step of steps) sendTo(step.mode, step.assetIds, step.role)
  return steps.length > 0
}

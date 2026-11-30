// Versions of a source: the source itself plus every result of the mode that was made from it (directly or through the chain of earlier
// results). Computed from the lineage graph the host returns (`GET /assets/:id/lineage`: the whole connected component).
import { isResultFor } from '../stage/batch.js'
import type { MakeMode } from '../page/studio-store.js'
import type { AssetEdge, AssetRecord } from '../workbench/types.js'

export interface Lineage { nodes: readonly AssetRecord[]; edges: readonly AssetEdge[] }
export interface VersionList {
  /** The first source of the chain (what "Source" means in the rail). */
  root: AssetRecord | undefined
  /** Results of the mode, oldest first. */
  versions: AssetRecord[]
}

/** Edge roles that make a child a "version" of its parent (a mask or a reference does not). */
const CHAIN_ROLES: readonly AssetEdge['role'][] = ['source', 'video']
const chain = (edge: AssetEdge): boolean => CHAIN_ROLES.includes(edge.role)

/** Expanded canvases (outpaint preparation) sit between a source and its result without being a version themselves. */
export const isPassThrough = (asset: Pick<AssetRecord, 'tags'>): boolean => asset.tags.includes('outpaint')

export function computeVersions(mode: MakeMode, sourceId: string | undefined, lineage: Lineage | undefined, extra: readonly (AssetRecord | undefined)[] = []): VersionList {
  if (sourceId === undefined) return { root: undefined, versions: [] }
  const nodes = new Map<string, AssetRecord>()
  for (const node of lineage?.nodes ?? []) nodes.set(node.id, node)
  const edges = lineage?.edges ?? []
  // Walk up while the asset is itself a step of this mode's chain.
  let rootId = sourceId
  const seen = new Set<string>([rootId])
  for (;;) {
    const here = nodes.get(rootId)
    if (here === undefined || !(isResultFor(here, mode) || isPassThrough(here))) break
    const parent = edges.find((e) => e.childId === rootId && chain(e))?.parentId
    if (parent === undefined || seen.has(parent)) break
    seen.add(parent); rootId = parent
  }
  // Walk down collecting this mode's results.
  const found = new Map<string, AssetRecord>()
  const queue = [rootId]
  const visited = new Set<string>(queue)
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const edge of edges) {
      if (edge.parentId !== current || !chain(edge) || visited.has(edge.childId)) continue
      visited.add(edge.childId); queue.push(edge.childId)
      const child = nodes.get(edge.childId)
      if (child !== undefined && isResultFor(child, mode)) found.set(child.id, child)
    }
  }
  // Results the lineage fetch has not caught up with (a job that just finished).
  for (const record of extra) if (record !== undefined && isResultFor(record, mode) && !found.has(record.id) && record.id !== rootId) found.set(record.id, record)
  const versions = [...found.values()].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
  return { root: nodes.get(rootId), versions }
}

/** "v3" for the third result. */
export const versionLabel = (index: number): string => `v${String(index + 1)}`

/** "4×" for a result that is about N times as wide as its source; undefined when sizes are unknown or the factor is ~1. */
export function scaleLabel(source: Pick<AssetRecord, 'width'> | undefined, result: Pick<AssetRecord, 'width'> | undefined): string | undefined {
  if (source?.width === undefined || result?.width === undefined || source.width <= 0) return undefined
  const factor = result.width / source.width
  if (factor < 1.15) return undefined
  const rounded = Math.round(factor * 10) / 10
  return `${String(Number.isInteger(rounded) ? rounded : rounded.toFixed(1))}×`
}

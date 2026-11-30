// Client-side types for the v2 host API. Host types are imported with `import type` only (docs/API.md).
import type {
  AssetEdge, AssetRecord, Capability, JobState, MediaKind, ModelDescriptor, Operation, OperationRequest, ParamSpec, ParamValue, ProviderId,
} from '../../v2/contracts.js'

export type { AssetEdge, AssetRecord, Capability, JobState, MediaKind, ModelDescriptor, Operation, OperationRequest, ParamSpec, ParamValue, ProviderId }

/** Job as returned by list/SSE/create (docs/API.md "JobView"). */
export interface JobView {
  id: string
  state: JobState
  op: Operation
  modelId: string
  provider: ProviderId
  createdAt: number
  updatedAt: number
  startedAt?: number
  finishedAt?: number
  progress?: number
  message?: string
  error?: { kind: string; message: string }
  assetIds: string[]
  origin: 'ui' | 'agent' | 'import'
  /** The session the job was started in (UI jobs: the session the Studio page was scoped to; agent jobs: the calling chat). */
  sessionId?: string
  /** That session's working directory, normalised. */
  workspaceRoot?: string
  prompt?: string
  estimateUsd?: number
  costUsd?: number
  costSource?: 'provider' | 'estimate'
  attempt: number
}

export interface EstimateResult {
  ok: boolean
  configured: boolean
  issues: { path: string; message: string }[]
  estimateUsd?: number
  model?: { id: string; label: string; async: 'sync' | 'job' }
}

export interface AssetQuery {
  q?: string
  kind?: MediaKind
  tag?: string
  model?: string
  favorite?: boolean
  /** Only assets that came out of a chat (collected from an agent tool result, or made by a Studio tool inside a session). */
  fromChats?: boolean
  collection?: string
  parent?: string
  /** Only assets made in this session (id). */
  session?: string
  /** Only assets made in this workspace (absolute folder, no trailing slash needed). */
  workspace?: string
  /** Only assets that belong to no session (imports, renders, legacy). */
  noSession?: boolean
  /** Leave out assets carrying ANY of these tags (done by the host; e.g. the Gallery's `mask` / `outpaint` helpers). */
  excludeTags?: string[]
  /** `newest` (default) or `oldest` first. */
  sort?: 'newest' | 'oldest'
}

/** One page of GET /assets. `nextBefore` is the cursor for the next page (pass it as `before`); absent on the last page. */
export interface AssetPage { items: AssetRecord[]; total: number; nextBefore?: string }

/** GET /scopes: what the All / This workspace / This session filter can offer. */
export interface ScopeSession { id: string; title: string; workspaceRoot?: string; count: number; lastAt: number }
export interface ScopeWorkspace { root: string; title: string; count: number; lastAt: number }
export interface Scopes { sessions: ScopeSession[]; workspaces: ScopeWorkspace[]; noSession: number }

export interface SpendRow { day: string; provider: string; usd: number; count: number }
export interface HfProject { slug: string; dir: string; running: boolean; port?: number; url?: string }
export interface HfStatus { available: boolean; cli?: string; projects: HfProject[] }
export interface HfOpen { slug: string; url: string; port: number; created: boolean; loopbackUrl?: string }
export interface ModelExample { title?: string; summary?: string; pageUrl: string; thumbUrl?: string; input?: Record<string, unknown> }

export const ACTIVE_STATES: readonly JobState[] = ['queued', 'submitting', 'running', 'finalizing']
export const isActive = (state: JobState): boolean => ACTIVE_STATES.includes(state)

export interface AgentMediaSummary { imported: number; alreadyThere: number; skipped: number; failed: number; filesScanned: number; sessionsScanned?: number; at: number }
export interface ChatRef { id: string; title?: string }

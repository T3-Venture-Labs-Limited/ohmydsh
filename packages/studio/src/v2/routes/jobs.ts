/** Job routes: submit, list, get, cancel, retry. The live channel is a Typert stream (../push.ts), not an HTTP stream. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { AdapterError, type JobRecord } from '../contracts.js'
import type { StudioCore } from '../core.js'
import { HttpError, fail, json, readJson, sameOrigin, url } from './http.js'
import { parseOperationRequest } from '../request.js'
import { SESSION_ID, type SessionDirectory } from '../sessions.js'

/** Compact view for lists and SSE: never includes the full request body (it can contain large params). */
export function jobView(job: JobRecord) {
  return {
    id: job.id, state: job.state, op: job.op, modelId: job.modelId, provider: job.provider, createdAt: job.createdAt, updatedAt: job.updatedAt,
    ...(job.startedAt === undefined ? {} : { startedAt: job.startedAt }), ...(job.finishedAt === undefined ? {} : { finishedAt: job.finishedAt }),
    ...(job.progress === undefined ? {} : { progress: job.progress }), ...(job.message === undefined ? {} : { message: job.message }), ...(job.error === undefined ? {} : { error: job.error }),
    assetIds: job.assetIds, origin: job.origin, ...(job.sessionId === undefined ? {} : { sessionId: job.sessionId }), ...(job.request.workspaceRoot === undefined ? {} : { workspaceRoot: job.request.workspaceRoot }), prompt: job.request.prompt ?? '', ...(job.estimateUsd === undefined ? {} : { estimateUsd: job.estimateUsd }),
    ...(job.costUsd === undefined ? {} : { costUsd: job.costUsd, costSource: job.costSource }), attempt: job.attempt,
  }
}

/**
 * The session a UI request says it belongs to, checked against the host's own session list. Absent means "no session". The workspace is
 * NOT taken from the body: it is the working directory the host knows for that session.
 */
async function sessionScope(raw: unknown, sessions: SessionDirectory | undefined): Promise<{ sessionId?: string; workspaceRoot?: string }> {
  const id = typeof raw === 'object' && raw !== null ? (raw as { sessionId?: unknown }).sessionId : undefined
  if (id === undefined || id === null) return {}
  if (typeof id !== 'string' || !SESSION_ID.test(id)) throw new HttpError(400, 'invalid-request', 'sessionId must be a session id')
  const session = await sessions?.get(id)
  if (session === undefined) throw new HttpError(400, 'unknown-session', 'The host does not know this session')
  return { sessionId: session.id, ...(session.cwd === undefined ? {} : { workspaceRoot: session.cwd }) }
}

export async function serveJobApi(core: StudioCore, req: IncomingMessage, res: ServerResponse, path: string, sessions?: SessionDirectory): Promise<void> {
  const method = req.method ?? 'GET'
  if (method !== 'GET' && method !== 'HEAD' && !sameOrigin(req)) return fail(res, 403, 'origin-rejected')
  try {
    if (path === '/jobs' && method === 'GET') {
      const p = url(req).searchParams
      const states = p.get('state')?.split(',').filter(Boolean) as JobRecord['state'][] | undefined
      const session = p.get('session')
      if (session !== null && !SESSION_ID.test(session)) throw new HttpError(400, 'invalid-request', 'session must be a session id')
      return json(res, 200, { jobs: core.db.listJobs({ ...(states === undefined ? {} : { states }), ...(session === null ? {} : { sessionId: session }), limit: Number(p.get('limit') ?? 100) }).map(jobView) })
    }
    if (path === '/estimate' && method === 'POST') {
      const body = await readJson(req)
      const scope = await sessionScope(body, sessions)
      const request = parseOperationRequest(body, 'ui', scope.sessionId, scope.workspaceRoot)
      return json(res, 200, await core.runner.preview(request))
    }
    if (path === '/jobs' && method === 'POST') {
      const body = await readJson(req)
      const scope = await sessionScope(body, sessions)
      const request = parseOperationRequest(body, 'ui', scope.sessionId, scope.workspaceRoot)
      const job = await core.runner.submit(request)
      return json(res, 202, { job: jobView(job) })
    }
    const m = /^\/jobs\/([^/]+)(?:\/(cancel|retry))?$/.exec(path)
    if (m !== null) {
      const id = m[1]!; const action = m[2]
      const job = core.db.getJob(id)
      if (job === undefined) return fail(res, 404, 'not-found')
      if (action === undefined && method === 'GET') return json(res, 200, { job: jobView(job), request: job.request })
      if (action === 'cancel' && method === 'POST') return json(res, 200, { job: jobView((await core.runner.cancel(id)) ?? job) })
      if (action === 'retry' && method === 'POST') return json(res, 202, { job: jobView(await core.runner.retry(id)) })
    }
    return fail(res, 404, 'not-found')
  } catch (error) { return replyError(res, error) }
}

export function replyError(res: ServerResponse, error: unknown): void {
  if (error instanceof HttpError) return fail(res, error.status, error.code, error.message === error.code ? undefined : error.message)
  if (error instanceof AdapterError) {
    const status = error.kind === 'invalid' || error.kind === 'unsupported' ? 400 : error.kind === 'auth' ? 401 : error.kind === 'quota' ? 402 : 502
    return fail(res, status, error.kind, error.message)
  }
  return fail(res, 500, 'server-error', error instanceof Error ? error.message : String(error))
}

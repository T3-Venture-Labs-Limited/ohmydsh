/** Session / workspace attribution: directory, background backfill, job and asset routes, scopes, push frames, and what a client cannot do. */
import { createServer, type Server } from 'node:http'
import { mkdir, mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jobsStream, type JobsFrame } from '../../src/v2/push.js'
import type { AssetRecord, ModelDescriptor, OperationRequest, ProviderAdapter, SubmitResult } from '../../src/v2/contracts.js'
import { createCore, type StudioCore } from '../../src/v2/core.js'
import { createV2Handler, ROUTE_BASE } from '../../src/v2/routes/index.js'
import { createSessionDirectory, normalizeRoot, SESSION_ID, type SessionInfo, type SessionsApi } from '../../src/v2/sessions.js'
import { SCOPE_BACKFILL_KEY, readScopeBackfill, runScopeBackfill } from '../../src/v2/scope-backfill.js'
import { AgentCapture } from '../../src/v2/agent-capture.js'
import { matches } from '../../src/client/workbench/gallery-data.js'

const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))
const model: ModelDescriptor = { id: 'openrouter:t/img', provider: 'openrouter', remoteId: 'img', label: 'T', capabilities: ['t2i'], inputs: {}, params: [], async: 'sync', curated: true }
const adapter: ProviderAdapter = {
  id: 'openrouter', isConfigured: async () => true, listModels: async () => [model],
  submit: async (_r: OperationRequest): Promise<SubmitResult> => ({ kind: 'done', outputs: [{ bytes: PNG, mediaType: 'image/png' }], cost: { usd: 0.02, source: 'provider' } }),
}
const okSubmit = adapter.submit

let dir: string; let ws: string; let wsLink: string; let ws2: string
let core: StudioCore; let server: Server; let base: string
let sessions: SessionInfo[]; let titles: Map<string, string>; let kicks: number; let withDirectory = true
const api = (): SessionsApi => ({
  list: async () => sessions, get: async id => sessions.find(s => s.id === id), titles: async ids => new Map(ids.filter(id => titles.has(id)).map(id => [id, titles.get(id)!] as const)),
  kickBackfill: () => { kicks++ },
})

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'studio-scopes-'))
  ws = join(dir, 'proj-a'); ws2 = join(dir, 'proj-b'); wsLink = join(dir, 'link-to-a')
  await mkdir(ws); await mkdir(ws2); await symlink(ws, wsLink)
  sessions = [{ id: 'sess-a', cwd: normalizeRoot(ws)! }, { id: 'sess-b', cwd: normalizeRoot(ws2)! }, { id: 'sess-nocwd' }]
  titles = new Map([['sess-a', 'Boats'], ['sess-b', 'Owls']]); kicks = 0; withDirectory = true
  adapter.submit = okSubmit
  core = createCore({ root: join(dir, 'studio'), runner: { sleep: async () => { await Promise.resolve() } } })
  core.registry.register(adapter)
  const handler = createV2Handler(core, undefined, undefined, undefined, withDirectory ? api() : undefined)
  server = createServer((req, res) => { void handler(req, res) })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}${ROUTE_BASE}`
})
afterEach(async () => { server.closeAllConnections(); await new Promise(r => server.close(r)); await core.close(); await rm(dir, { recursive: true, force: true }) })

const post = (path: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
const get = async <T = Record<string, unknown>>(path: string): Promise<{ status: number; body: T }> => { const r = await fetch(base + path); return { status: r.status, body: await r.json() as T } }
const req = (extra: Record<string, unknown> = {}) => ({ op: 'generate', modelId: model.id, prompt: 'a boat', inputs: {}, params: {}, ...extra })

let n = 0
function seed(patch: Partial<AssetRecord> & { createdAt: number }): AssetRecord {
  n++
  const id = `ASSET${String(n).padStart(6, '0')}`
  const asset: AssetRecord = { id, sha256: String(n).padStart(64, '0'), kind: 'image', ext: 'png', mime: 'image/png', bytes: 10, source: 'generated', favorite: false, tags: [], ...patch }
  core.db.insertAsset(asset)
  return asset
}

describe('normalizeRoot / session ids', () => {
  it('resolves symlinks and trailing slashes, and rejects anything that is not an absolute folder', () => {
    expect(normalizeRoot(`${ws}/`)).toBe(normalizeRoot(wsLink))
    expect(normalizeRoot(join(dir, 'gone', 'deeper') + '///')).toBe(join(dir, 'gone', 'deeper'))   // a removed folder keeps its lexical form
    for (const bad of [undefined, '', 'relative/dir', '/', '//', 'a\0b', `/${'x'.repeat(600)}`]) expect(normalizeRoot(bad as string)).toBeUndefined()
    expect(SESSION_ID.test('783eb939-ccb4-4231-9fb8-9230977d4605')).toBe(true)
    for (const bad of ['', '../../etc', 'a/b', 'a b', '-lead', 'x'.repeat(121), 'a\0']) expect(SESSION_ID.test(bad)).toBe(false)
  })
})

describe('session directory', () => {
  it('lists sessions from sessionQuery with normalised cwds, caches briefly, and survives failures', async () => {
    let calls = 0; let fail = false; let now = 1000
    const dirq = createSessionDirectory(() => ({
      listSessions: async () => { calls++; if (fail) throw new Error('boom'); return [{ header: { id: 'one', cwd: `${ws}/` } }, { header: { id: '../bad' } }, { header: { id: 'two' } }] },
      readTitleSnapshots: async ids => ids.map(id => (id === 'one' ? { sessionId: id, status: 'fulfilled' as const, value: { title: { title: '  First  ' } } } : { sessionId: id, status: 'rejected' as const })),
    }), { now: () => now, listTtlMs: 5000, titleTtlMs: 60_000 })
    expect(await dirq.list()).toEqual([{ id: 'one', cwd: normalizeRoot(ws) }, { id: 'two' }])
    expect(await dirq.get('one')).toMatchObject({ id: 'one' }); expect(await dirq.get('nope')).toBeUndefined(); expect(await dirq.get('../etc')).toBeUndefined()
    expect(calls).toBe(1)
    now += 6000; fail = true
    expect(await dirq.list()).toEqual([]); expect(calls).toBe(2)   // a failing host knows no sessions: attribution fails closed
    expect([...(await dirq.titles(['one', 'two']))]).toEqual([['one', 'First']])
    const none = createSessionDirectory(() => undefined)
    expect(await none.list()).toEqual([]); expect(await none.get('x')).toBeUndefined(); expect((await none.titles(['x'])).size).toBe(0)
  })
})

describe('scope backfill', () => {
  it('fills workspace roots for known sessions, leaves unknown / cwd-less ones, and re-runs cheaply', async () => {
    const known = seed({ createdAt: 1000, sessionId: 'sess-a' })
    const alsoKnown = seed({ createdAt: 2000, sessionId: 'sess-a', workspacePath: join(ws, 'saved.png') })
    const other = seed({ createdAt: 3000, sessionId: 'sess-b' })
    const gone = seed({ createdAt: 4000, sessionId: 'sess-deleted' })
    const noCwd = seed({ createdAt: 5000, sessionId: 'sess-nocwd' })
    const done = seed({ createdAt: 6000, sessionId: 'sess-a', workspaceRoot: '/keep/me' })
    const library = seed({ createdAt: 7000 })
    const first = await runScopeBackfill(core, api(), { yieldMs: 0, now: () => 42 })
    expect(first).toEqual({ sessions: 4, updated: 3, unresolved: 2, at: 42 })
    const root = (a: AssetRecord) => core.db.getAsset(a.id)!.workspaceRoot
    expect([root(known), root(alsoKnown), root(other)]).toEqual([normalizeRoot(ws), normalizeRoot(ws), normalizeRoot(ws2)])
    expect(core.db.getAsset(alsoKnown.id)!.workspacePath).toBe(join(ws, 'saved.png'))   // the saved file path is not touched
    expect(root(gone)).toBeUndefined(); expect(root(noCwd)).toBeUndefined(); expect(root(library)).toBeUndefined(); expect(root(done)).toBe('/keep/me')
    expect(readScopeBackfill(core)).toEqual(first); expect(core.db.getSetting(SCOPE_BACKFILL_KEY)).toBeDefined()
    // Second run: only what is still unknown is looked at; nothing changes.
    expect(await runScopeBackfill(core, api(), { yieldMs: 0, now: () => 43 })).toEqual({ sessions: 2, updated: 0, unresolved: 2, at: 43 })
    // The host learns the session later (it was only missing from the list): the next run attributes it.
    sessions.push({ id: 'sess-deleted', cwd: normalizeRoot(ws2)! })
    expect(await runScopeBackfill(core, api(), { yieldMs: 0 })).toMatchObject({ sessions: 2, updated: 1, unresolved: 1 })
    expect(root(gone)).toBe(normalizeRoot(ws2))
    // Nothing waiting: the session list is not even read.
    core.db.setSessionWorkspace('sess-nocwd', '/x')
    const never = { list: async () => { throw new Error('should not list') } }
    expect(await runScopeBackfill(core, never, { yieldMs: 0 })).toMatchObject({ sessions: 0, updated: 0, unresolved: 0 })
  })

  it('works in small batches and yields to the event loop between them', async () => {
    for (let i = 0; i < 12; i++) { sessions.push({ id: `bulk-${String(i)}`, cwd: normalizeRoot(ws)! }); seed({ createdAt: 100 + i, sessionId: `bulk-${String(i)}` }) }
    let ticks = 0; const timer = setInterval(() => { ticks++ }, 1)
    const summary = await runScopeBackfill(core, api(), { batch: 3, yieldMs: 5 })
    clearInterval(timer)
    expect(summary).toMatchObject({ sessions: 12, updated: 12, unresolved: 0 })
    expect(ticks).toBeGreaterThanOrEqual(3)   // 4 batches, 3 pauses: timers kept firing, the host thread was not held
    expect(core.db.sessionsWithoutWorkspace()).toEqual([])
  })

  it('archived sessions are still in the host list, so their media is attributed like any other', async () => {
    // Archiving hides a chat in the sidebar; sessionQuery.listSessions still returns it. The directory therefore treats it as known.
    const dirq = createSessionDirectory(() => ({ listSessions: async () => [{ header: { id: 'archived-1', cwd: ws } }] }))
    const a = seed({ createdAt: 10, sessionId: 'archived-1' })
    await runScopeBackfill(core, dirq, { yieldMs: 0 })
    expect(core.db.getAsset(a.id)!.workspaceRoot).toBe(normalizeRoot(ws))
  })
})

describe('agent capture writes the workspace root', () => {
  it('stores the session cwd as workspaceRoot (normalised) and never as workspacePath', async () => {
    const attachments = new Map<string, Uint8Array>([['att', PNG]])
    const capture = new AgentCapture({ core, home: join(dir, 'home'), enabled: () => true, readAttachment: async r => attachments.get(String(r.attachmentId))! })
    const t = Date.now()
    capture.onEvent({ id: 'sess-a', header: { cwd: `${wsLink}/` } }, { type: 'tool/call', time: t, data: { callId: 'c', name: 'image_generate', arguments: '{"prompt":"x"}' } })
    capture.onEvent({ id: 'sess-a', header: { cwd: `${wsLink}/` } }, { type: 'tool/result', time: t, data: { message: { toolCallId: 'c', content: [{ type: 'image', attachment: { attachmentId: 'att', mediaType: 'image/png', bytes: PNG.length, width: 1, height: 1 } }] } } })
    await capture.idle(); capture.dispose()
    const [asset] = core.db.queryAssets({ source: 'agent' }).items
    expect(asset).toMatchObject({ sessionId: 'sess-a', workspaceRoot: normalizeRoot(ws) })
    expect(asset!.workspacePath).toBeUndefined()
  })
})

describe('POST /jobs and /estimate with sessionId', () => {
  it('attributes the job and its assets to the session and to the workspace the HOST knows for it', async () => {
    const created = await post('/jobs', req({ sessionId: 'sess-a' }))
    expect(created.status).toBe(202)
    const { job } = await created.json() as { job: { id: string; sessionId?: string; workspaceRoot?: string } }
    expect(job).toMatchObject({ sessionId: 'sess-a', workspaceRoot: normalizeRoot(ws) })
    const done = await core.runner.wait(job.id, 5000)
    expect(done.state).toBe('succeeded')
    const asset = core.db.getAsset(done.assetIds[0]!)!
    expect(asset).toMatchObject({ sessionId: 'sess-a', workspaceRoot: normalizeRoot(ws), source: 'generated' })
    expect(asset.workspacePath).toBeUndefined()
    expect((await get<{ job: { sessionId: string; workspaceRoot: string } }>(`/jobs/${job.id}`)).body.job).toMatchObject({ sessionId: 'sess-a' })
  })

  it('no sessionId means no session; a session the host lists without a cwd has no workspace; null counts as absent', async () => {
    for (const body of [req(), req({ sessionId: null })]) {
      const { job } = await (await post('/jobs', body)).json() as { job: { id: string; sessionId?: string; workspaceRoot?: string } }
      expect(job.sessionId).toBeUndefined(); expect(job.workspaceRoot).toBeUndefined()
      const asset = core.db.getAsset((await core.runner.wait(job.id, 5000)).assetIds[0]!)!
      expect(asset.sessionId).toBeUndefined(); expect(asset.workspaceRoot).toBeUndefined()
    }
    const { job } = await (await post('/jobs', req({ sessionId: 'sess-nocwd' }))).json() as { job: { id: string; sessionId?: string; workspaceRoot?: string } }
    expect(job.sessionId).toBe('sess-nocwd'); expect(job.workspaceRoot).toBeUndefined()
  })

  it('rejects a session the host does not list with 400 unknown-session and creates nothing', async () => {
    const before = core.db.listJobs().length
    for (const path of ['/jobs', '/estimate']) {
      const r = await post(path, req({ sessionId: 'sess-someone-elses' }))
      expect(r.status).toBe(400); expect((await r.json() as { error: string }).error).toBe('unknown-session')
    }
    expect(core.db.listJobs()).toHaveLength(before); expect(core.db.queryAssets({}).total).toBe(0)
  })

  it('rejects malformed session ids as invalid-request, never as a lookup', async () => {
    for (const sessionId of ['../../etc/passwd', 'a/b', '', ' ', 'x'.repeat(500), 7, { id: 'sess-a' }, ['sess-a'], true]) {
      const r = await post('/jobs', req({ sessionId }))
      expect(r.status, JSON.stringify(sessionId)).toBe(400); expect((await r.json() as { error: string }).error).toBe('invalid-request')
    }
    expect(core.db.listJobs()).toHaveLength(0)
  })

  it('/estimate validates the session too and still prices without one', async () => {
    expect((await post('/estimate', req({ sessionId: 'sess-a' }))).status).toBe(200)
    expect((await post('/estimate', req())).status).toBe(200)
    expect((await post('/estimate', req({ sessionId: 'nope' }))).status).toBe(400)
  })

  it('a workspaceRoot (or any attribution field) in the body is ignored: the host decides', async () => {
    const { job } = await (await post('/jobs', req({ sessionId: 'sess-a', workspaceRoot: '/etc', workspacePath: '/etc/passwd', origin: 'agent' }))).json() as { job: { id: string; workspaceRoot?: string; origin: string } }
    expect(job.workspaceRoot).toBe(normalizeRoot(ws)); expect(job.origin).toBe('ui')
    const withoutSession = await (await post('/jobs', req({ workspaceRoot: '/etc' }))).json() as { job: { id: string; workspaceRoot?: string } }
    expect(withoutSession.job.workspaceRoot).toBeUndefined()
    await core.runner.wait(job.id, 5000); await core.runner.wait(withoutSession.job.id, 5000)
    expect(core.db.queryAssets({ workspaceRoot: '/etc' }).total).toBe(0)
  })

  it('fails closed when the host has no session list at all', async () => {
    const bare = createV2Handler(core)
    const s2 = createServer((rq, rs) => { void bare(rq, rs) }); await new Promise<void>(r => s2.listen(0, '127.0.0.1', r))
    const url = `http://127.0.0.1:${String((s2.address() as AddressInfo).port)}${ROUTE_BASE}`
    try {
      const r = await fetch(`${url}/jobs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req({ sessionId: 'sess-a' })) })
      expect(r.status).toBe(400); expect((await r.json() as { error: string }).error).toBe('unknown-session')
      expect((await fetch(`${url}/jobs`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req()) })).status).toBe(202)
    } finally { s2.closeAllConnections(); await new Promise(r => s2.close(r)) }
  })

  it('same-origin admission is unchanged: a cross-origin or cross-site POST is refused before the body is looked at', async () => {
    for (const headers of [{ origin: 'https://evil.example' }, { 'sec-fetch-site': 'cross-site' }]) {
      const r = await post('/jobs', req({ sessionId: 'sess-a' }), headers)
      expect(r.status).toBe(403); expect((await r.json() as { error: string }).error).toBe('origin-rejected')
      expect((await post('/estimate', req({ sessionId: 'sess-a' }), headers)).status).toBe(403)
    }
    expect(core.db.listJobs()).toHaveLength(0)
    expect((await post('/jobs', req({ sessionId: 'sess-a' }), { origin: new URL(base).origin })).status).toBe(202)
  })

  it('a retried job keeps its session and workspace', async () => {
    adapter.submit = async () => { throw Object.assign(new Error('x'), { name: 'AdapterError', kind: 'auth' }) }
    const { job } = await (await post('/jobs', req({ sessionId: 'sess-b' }))).json() as { job: { id: string } }
    await core.runner.wait(job.id, 5000)
    adapter.submit = okSubmit
    const retried = await (await post(`/jobs/${job.id}/retry`, {})).json() as { job: { id: string; sessionId: string; workspaceRoot: string } }
    expect(retried.job).toMatchObject({ sessionId: 'sess-b', workspaceRoot: normalizeRoot(ws2) })
    expect(core.db.getAsset((await core.runner.wait(retried.job.id, 5000)).assetIds[0]!)).toMatchObject({ sessionId: 'sess-b', workspaceRoot: normalizeRoot(ws2) })
  })
})

describe('GET /jobs?session=', () => {
  it('lists only that session\'s jobs and rejects malformed ids', async () => {
    const mk = async (extra: Record<string, unknown>) => { const { job } = await (await post('/jobs', req(extra))).json() as { job: { id: string } }; await core.runner.wait(job.id, 5000); return job.id }
    const a1 = await mk({ sessionId: 'sess-a' }); const a2 = await mk({ sessionId: 'sess-a' }); const b1 = await mk({ sessionId: 'sess-b' }); const none = await mk({})
    const ids = async (q: string) => (await get<{ jobs: { id: string }[] }>(`/jobs${q}`)).body.jobs.map(j => j.id).sort()
    expect(await ids('?session=sess-a')).toEqual([a1, a2].sort()); expect(await ids('?session=sess-b')).toEqual([b1])
    expect(await ids('?session=sess-unknown')).toEqual([]); expect(await ids('')).toEqual([a1, a2, b1, none].sort())
    expect(await ids('?session=sess-a&state=failed')).toEqual([])
    for (const bad of ['..%2F..', 'a%20b', '%00']) expect((await get(`/jobs?session=${bad}`)).status).toBe(400)
    expect((await get<{ jobs: { sessionId?: string; workspaceRoot?: string }[] }>('/jobs?session=sess-a')).body.jobs[0]).toMatchObject({ sessionId: 'sess-a', workspaceRoot: normalizeRoot(ws) })
  })
})

describe('GET /assets scope filters', () => {
  let a1: AssetRecord; let a2: AssetRecord; let b1: AssetRecord; let lib1: AssetRecord; let lib2: AssetRecord; let gone: AssetRecord
  beforeEach(() => {
    const rootA = normalizeRoot(ws)!; const rootB = normalizeRoot(ws2)!
    a1 = seed({ createdAt: 1000, sessionId: 'sess-a', workspaceRoot: rootA, prompt: 'sail' })
    a2 = seed({ createdAt: 3000, sessionId: 'sess-a', workspaceRoot: rootA, kind: 'video', ext: 'mp4', mime: 'video/mp4' })
    b1 = seed({ createdAt: 2000, sessionId: 'sess-b', workspaceRoot: rootB })
    lib1 = seed({ createdAt: 4000, source: 'import' })
    lib2 = seed({ createdAt: 500, source: 'import' })
    gone = seed({ createdAt: 6000, sessionId: 'sess-a', workspaceRoot: rootA, deletedAt: 7000 })
  })
  const ids = async (q: string) => (await get<{ items: AssetRecord[]; total: number }>(`/assets${q}`)).body.items.map(a => a.id)

  it('session= and workspace= are equality filters; noSession=1 keeps only the unattributed', async () => {
    expect(await ids('?session=sess-a')).toEqual([a2.id, a1.id]); expect(await ids('?session=sess-b')).toEqual([b1.id]); expect(await ids('?session=sess-zzz')).toEqual([])
    expect(await ids(`?workspace=${encodeURIComponent(ws)}`)).toEqual([a2.id, a1.id])
    expect(await ids(`?workspace=${encodeURIComponent(ws2 + '/')}`)).toEqual([b1.id])               // trailing slash normalised
    expect(await ids(`?workspace=${encodeURIComponent(wsLink)}`)).toEqual([a2.id, a1.id])           // symlinked spelling normalised
    expect(await ids(`?workspace=${encodeURIComponent(join(dir, 'proj-c'))}`)).toEqual([])
    expect(await ids('?noSession=1')).toEqual([lib1.id, lib2.id])
    expect(await ids('')).toEqual([lib1.id, a2.id, b1.id, a1.id, lib2.id])
  })

  it('composes with the existing filters', async () => {
    expect(await ids('?session=sess-a&kind=video')).toEqual([a2.id]); expect(await ids('?session=sess-a&q=sail')).toEqual([a1.id])
    expect(await ids(`?workspace=${encodeURIComponent(ws)}&session=sess-b`)).toEqual([])
    expect((await get<{ total: number }>('/assets?session=sess-a&limit=1')).body.total).toBe(2)
  })

  it('malformed scope parameters are 400, never a silent "all"', async () => {
    for (const q of ['session=..%2F', 'session=a%20b', 'workspace=relative', 'workspace=', 'workspace=%2F', 'sort=sideways', 'before=abc', 'before=1:2:3', 'before=-5', 'session=sess-a&noSession=1']) {
      const r = await get<{ error: string }>(`/assets?${q}`)
      expect(r.status, q).toBe(400); expect(r.body.error).toBe('invalid-request')
    }
  })

  it('sort=oldest reverses the order', async () => {
    expect(await ids('?sort=oldest')).toEqual([lib2.id, a1.id, b1.id, a2.id, lib1.id]); expect(await ids('?sort=newest')).toEqual([lib1.id, a2.id, b1.id, a1.id, lib2.id])
    expect(await ids('?sort=oldest&session=sess-a')).toEqual([a1.id, a2.id])
  })

  it('before= pages without gaps or repeats in both directions, with ties inside one millisecond', async () => {
    const tie1 = seed({ createdAt: 3000 }); const tie2 = seed({ createdAt: 3000 })
    const walk = async (sort: string): Promise<string[]> => {
      const seen: string[] = []; let cursor: string | undefined
      for (let page = 0; page < 20; page++) {
        const r = await get<{ items: AssetRecord[]; total: number; nextBefore?: string }>(`/assets?sort=${sort}&limit=2${cursor === undefined ? '' : `&before=${encodeURIComponent(cursor)}`}`)
        expect(r.body.total).toBe(7)   // total ignores the cursor
        seen.push(...r.body.items.map(a => a.id)); cursor = r.body.nextBefore
        if (cursor === undefined) break
      }
      return seen
    }
    const newest = await walk('newest'); const oldest = await walk('oldest')
    expect(newest).toHaveLength(7); expect(new Set(newest).size).toBe(7); expect(oldest).toEqual([...newest].reverse())
    expect(newest).toEqual((await get<{ items: AssetRecord[] }>('/assets?limit=100')).body.items.map(a => a.id))
    expect([tie1.id, tie2.id].every(id => newest.includes(id))).toBe(true)
    // A bare timestamp works as a cursor, and the last page has no nextBefore.
    expect(await ids('?before=3000')).toEqual([b1.id, a1.id, lib2.id]); expect(await ids('?sort=oldest&before=3000')).toEqual([lib1.id])
    expect((await get<{ nextBefore?: string }>('/assets?limit=100')).body.nextBefore).toBeUndefined()
  })
})

describe('GET /scopes', () => {
  it('counts live assets per session and workspace, titles them from the host, and kicks the backfill', async () => {
    const rootA = normalizeRoot(ws)!; const rootB = normalizeRoot(ws2)!
    seed({ createdAt: 1000, sessionId: 'sess-a', workspaceRoot: rootA }); seed({ createdAt: 3000, sessionId: 'sess-a', workspaceRoot: rootA })
    seed({ createdAt: 2000, sessionId: 'sess-b', workspaceRoot: rootB }); seed({ createdAt: 9000, sessionId: 'sess-a', workspaceRoot: rootA, deletedAt: 9500 })
    seed({ createdAt: 1500, sessionId: 'sess-nocwd' })                                  // known session, no workspace yet
    seed({ createdAt: 1200, sessionId: 'sess-deleted-chat' })                           // a chat the host no longer has
    seed({ createdAt: 100, source: 'import' }); seed({ createdAt: 200, source: 'import' })
    seed({ createdAt: 300, workspaceRoot: '/legacy/place', source: 'import' })          // legacy rows can have a workspace without a session
    const r = await get<{ sessions: Record<string, unknown>[]; workspaces: Record<string, unknown>[]; noSession: number }>('/scopes')
    expect(r.status).toBe(200)
    expect(r.body.sessions).toEqual([
      { id: 'sess-a', title: 'Boats', workspaceRoot: rootA, count: 2, lastAt: 3000 },
      { id: 'sess-b', title: 'Owls', workspaceRoot: rootB, count: 1, lastAt: 2000 },
      { id: 'sess-nocwd', title: 'Untitled session', count: 1, lastAt: 1500 },
      { id: 'sess-deleted-chat', title: 'Untitled session', count: 1, lastAt: 1200 },
    ])
    expect(r.body.workspaces).toEqual([
      { root: rootA, title: 'proj-a', count: 2, lastAt: 3000 }, { root: rootB, title: 'proj-b', count: 1, lastAt: 2000 }, { root: '/legacy/place', title: 'place', count: 1, lastAt: 300 },
    ])
    expect(r.body.noSession).toBe(3)
    expect(kicks).toBe(1)
    expect((await get<{ sessions: unknown[] }>('/scopes?limit=2')).body.sessions).toHaveLength(2)
    expect((await post('/scopes', {})).status).toBe(405)
  })

  it('falls back to the host\'s cwd for a session whose assets have no workspace yet, and works without a directory', async () => {
    seed({ createdAt: 10, sessionId: 'sess-b' })
    expect((await get<{ sessions: { workspaceRoot?: string }[] }>('/scopes')).body.sessions[0]!.workspaceRoot).toBe(normalizeRoot(ws2))
    const bare = createV2Handler(core); const s2 = createServer((rq, rs) => { void bare(rq, rs) }); await new Promise<void>(r => s2.listen(0, '127.0.0.1', r))
    try {
      const body = await (await fetch(`http://127.0.0.1:${String((s2.address() as AddressInfo).port)}${ROUTE_BASE}/scopes`)).json() as { sessions: { id: string; title: string }[]; noSession: number }
      expect(body.sessions).toEqual([expect.objectContaining({ id: 'sess-b', title: 'Untitled session' })]); expect(body.noSession).toBe(0)
    } finally { s2.closeAllConnections(); await new Promise(r => s2.close(r)) }
  })

  it('is empty on a fresh library', async () => {
    expect((await get('/scopes')).body).toEqual({ sessions: [], workspaces: [], noSession: 0 })
  })
})

describe('excludeTags (GET /assets and GET /scopes)', () => {
  let rootA: string; let keep: AssetRecord[]; let mask: AssetRecord; let outpaint: AssetRecord; let both: AssetRecord; let other: AssetRecord
  beforeEach(() => {
    rootA = normalizeRoot(ws)!
    keep = [1, 2, 3, 4, 5, 6].map(i => seed({ createdAt: i * 1000, sessionId: 'sess-a', workspaceRoot: rootA, ...(i === 2 ? { favorite: true } : {}) }))
    mask = seed({ createdAt: 2500, sessionId: 'sess-a', workspaceRoot: rootA, tags: ['mask'], favorite: true })
    outpaint = seed({ createdAt: 3500, sessionId: 'sess-a', workspaceRoot: rootA, tags: ['outpaint'] })
    both = seed({ createdAt: 4500, sessionId: 'sess-b', workspaceRoot: normalizeRoot(ws2)!, tags: ['mask', 'outpaint'] })
    other = seed({ createdAt: 5500, sessionId: 'sess-b', workspaceRoot: normalizeRoot(ws2)!, tags: ['keeper'] })
    seed({ createdAt: 600, source: 'import', tags: ['mask'] }); seed({ createdAt: 700, source: 'import' })
  })
  type Page = { items: AssetRecord[]; total: number; nextBefore?: string }
  const page = (q: string) => get<Page>(`/assets${q}`)

  it('drops assets carrying ANY listed tag; unknown tags and an empty list change nothing', async () => {
    const r = await page('?excludeTags=mask,outpaint&limit=100')
    expect(r.body.items.map(a => a.id)).not.toEqual(expect.arrayContaining([mask.id])); expect(r.body.total).toBe(8)
    expect(r.body.items.some(a => [mask, outpaint, both].some(h => h.id === a.id))).toBe(false)
    expect((await page('?excludeTags=mask&limit=100')).body.total).toBe(9)       // only the mask carriers go
    expect((await page('?excludeTags=nothing-has-this&limit=100')).body.total).toBe(12)
    expect((await page('?excludeTags=&limit=100')).body.total).toBe(12)
    expect((await page('?excludeTags=%20MASK%20,,outpaint&limit=100')).body.total).toBe(8)   // trimmed, case-insensitive like tags
    expect((await page('?excludeTags=keeper&limit=100')).body.items.some(a => a.id === other.id)).toBe(false)
  })

  it('composes with scope, kind, favourite, tag, model and text filters', async () => {
    const ex = 'excludeTags=mask,outpaint'
    expect((await page(`?${ex}&session=sess-a`)).body.total).toBe(6)
    expect((await page(`?${ex}&session=sess-b`)).body.total).toBe(1)
    expect((await page(`?${ex}&workspace=${encodeURIComponent(rootA)}`)).body.total).toBe(6)
    expect((await page(`?${ex}&noSession=1`)).body.total).toBe(1)
    expect((await page(`?${ex}&favorite=1`)).body.items.map(a => a.id)).toEqual([keep[1]!.id])
    expect((await page(`?${ex}&kind=video`)).body.total).toBe(0)
    expect((await page(`?${ex}&tag=keeper`)).body.items.map(a => a.id)).toEqual([other.id])
    expect((await page(`?${ex}&tag=mask`)).body.total).toBe(0)                     // asking for a tag you also exclude is empty, not an error
  })

  it('pages and totals stay consistent: no short pages, no gaps, with the cursor in both directions', async () => {
    for (const sort of ['newest', 'oldest']) {
      const seen: string[] = []; let cursor: string | undefined; let pages = 0
      for (; pages < 20; pages++) {
        const r = await page(`?excludeTags=mask,outpaint&sort=${sort}&limit=3${cursor === undefined ? '' : `&before=${encodeURIComponent(cursor)}`}`)
        expect(r.body.total).toBe(8)
        cursor = r.body.nextBefore
        if (cursor !== undefined) expect(r.body.items).toHaveLength(3)           // every non-final page is full: nothing hidden after the fact
        seen.push(...r.body.items.map(a => a.id))
        if (cursor === undefined) break
      }
      expect(seen).toHaveLength(8); expect(new Set(seen).size).toBe(8); expect(pages).toBe(2)
      expect(seen.every(id => ![mask, outpaint, both].some(h => h.id === id))).toBe(true)
    }
  })

  it('validates like tags: capped at 20 names, names over 40 characters are ignored', async () => {
    const many = Array.from({ length: 25 }, (_, i) => `t${String(i)}`)
    expect((await page(`?excludeTags=${[...many.slice(0, 19), 'mask', ...many.slice(19)].join(',')}&limit=100`)).body.total).toBe(9) // mask is name #20: still applied
    expect((await page(`?excludeTags=${[...many.slice(0, 20), 'mask'].join(',')}&limit=100`)).body.total).toBe(12)      // name #21 is dropped
    expect((await page(`?excludeTags=${'x'.repeat(41)}&limit=100`)).body.total).toBe(12)
  })

  it('GET /scopes applies it to sessions, workspaces and noSession', async () => {
    type Scopes = { sessions: { id: string; count: number }[]; workspaces: { root: string; count: number }[]; noSession: number }
    const all = (await get<Scopes>('/scopes')).body
    expect(all.sessions.find(s => s.id === 'sess-a')!.count).toBe(8); expect(all.sessions.find(s => s.id === 'sess-b')!.count).toBe(2); expect(all.noSession).toBe(2)
    const clean = (await get<Scopes>('/scopes?excludeTags=mask,outpaint')).body
    expect(clean.sessions.find(s => s.id === 'sess-a')!.count).toBe(6); expect(clean.sessions.find(s => s.id === 'sess-b')!.count).toBe(1)
    expect(clean.workspaces.find(w => w.root === rootA)!.count).toBe(6); expect(clean.noSession).toBe(1)
    // A session whose every asset is a helper disappears from the list.
    seed({ createdAt: 9000, sessionId: 'sess-nocwd', tags: ['mask'] })
    expect((await get<Scopes>('/scopes?excludeTags=mask')).body.sessions.some(s => s.id === 'sess-nocwd')).toBe(false)
    expect((await get<Scopes>('/scopes')).body.sessions.some(s => s.id === 'sess-nocwd')).toBe(true)
  })
})

describe('push frames carry the scope', () => {
  it('job and asset frames include sessionId and workspaceRoot', async () => {
    const abort = new AbortController(); const frames: JobsFrame[] = []
    const reader = (async () => { for await (const f of jobsStream(core, abort.signal)) frames.push(f) })()
    await vi.waitFor(() => { expect(frames[0]?.event).toBe('snapshot') })
    await post('/jobs', req({ sessionId: 'sess-a' }))
    await vi.waitFor(() => { expect(frames.some(f => f.event === 'asset')).toBe(true); expect(frames.some(f => f.event === 'job' && (f.data as { state: string }).state === 'succeeded')).toBe(true) })
    abort.abort(); await reader
    expect(frames.find(f => f.event === 'asset')!.data).toMatchObject({ sessionId: 'sess-a', workspaceRoot: normalizeRoot(ws) })
    for (const f of frames.filter(x => x.event === 'job')) expect(f.data).toMatchObject({ sessionId: 'sess-a', workspaceRoot: normalizeRoot(ws) })
  })
})

describe('client matches() for the scope filters', () => {
  const asset = (patch: Partial<AssetRecord> = {}): AssetRecord => ({ id: 'a1234567', sha256: 'x', kind: 'image', ext: 'png', mime: 'image/png', bytes: 1, createdAt: 1, source: 'generated', favorite: false, tags: [], ...patch })
  it('keeps live inserts inside the active scope', () => {
    expect(matches(asset({ sessionId: 's1' }), { session: 's1' })).toBe(true); expect(matches(asset({ sessionId: 's2' }), { session: 's1' })).toBe(false); expect(matches(asset(), { session: 's1' })).toBe(false)
    expect(matches(asset({ workspaceRoot: '/w/a' }), { workspace: '/w/a/' })).toBe(true); expect(matches(asset({ workspaceRoot: '/w/b' }), { workspace: '/w/a' })).toBe(false); expect(matches(asset(), { workspace: '/w/a' })).toBe(false)
    expect(matches(asset(), { noSession: true })).toBe(true); expect(matches(asset({ sessionId: 's1' }), { noSession: true })).toBe(false)
    expect(matches(asset({ sessionId: 's1', workspaceRoot: '/w/a' }), { session: 's1', workspace: '/w/a', kind: 'image' })).toBe(true)
    expect(matches(asset(), { sort: 'oldest' })).toBe(false)   // a new asset belongs to the end of an oldest-first list, which is not loaded
    expect(matches(asset(), { sort: 'newest' })).toBe(true)
  })
})

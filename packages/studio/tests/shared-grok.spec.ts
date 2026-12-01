import { mkdtemp, readFile, readdir, rm, stat, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SharedGrok, SHARED_EXPIRED_MESSAGE } from '../src/subscription/shared-grok.js'
import { GROK_OWN_EXPIRED_MESSAGE, SubscriptionManager } from '../src/subscription/manager.js'

/**
 * The shared Grok login (the Subscriptions plugin's auth.json): cooperative
 * refresh protocol, never touching other providers' entries. Temp dirs and a
 * mocked fetch only: no real DSH home, no network.
 */

const NOW = 1_800_000_000_000
const KEY = 'user@example.com'

let home: string
let storePath: string

function tokenResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function store(account: Record<string, unknown> = {}, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    grok: {
      default: KEY,
      accounts: {
        [KEY]: { accessToken: 'at-old', refreshToken: 'rt-old', expiresAt: NOW - 1000, tokenEndpoint: 'https://auth.x.ai/oauth2/token', scopes: 'openid api:access', account: KEY, ...account },
        'other@example.com': { accessToken: 'at-other', refreshToken: 'rt-other', expiresAt: NOW + 3_600_000, account: 'other@example.com' },
      },
    },
    claude: { default: 'c', accounts: { c: { accessToken: 'claude-at', refreshToken: 'claude-rt', expiresAt: NOW + 5000 } } },
    futureKey: { keep: ['me', 1] },
    ...extra,
  }
}

async function put(value: unknown): Promise<void> {
  await mkdir(join(home, 'plugins', 'subscriptions'), { recursive: true })
  await writeFile(storePath, typeof value === 'string' ? value : JSON.stringify(value, null, 2), { mode: 0o600 })
}
async function get(): Promise<Record<string, any>> { return JSON.parse(await readFile(storePath, 'utf8')) as Record<string, any> }

function shared(fetchMock: ReturnType<typeof vi.fn>): SharedGrok {
  return new SharedGrok({ home, fetch: fetchMock as unknown as typeof fetch, now: () => NOW })
}

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'studio-shared-grok-'))
  storePath = join(home, 'plugins', 'subscriptions', 'auth.json')
})
afterEach(async () => { await rm(home, { recursive: true, force: true }) })

describe('shared Grok login', () => {
  it('uses a fresh stored token without calling the token endpoint', async () => {
    await put(store({ accessToken: 'at-fresh', expiresAt: NOW + 600_000 }))
    const fetchMock = vi.fn()
    const session = await shared(fetchMock).sharedGrokSession()
    expect(session?.accessToken).toBe('at-fresh')
    expect(session?.email).toBe(KEY)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not refresh before the last minute (the plugin preempts at two minutes)', async () => {
    await put(store({ accessToken: 'at-90s', expiresAt: NOW + 90_000 }))
    const fetchMock = vi.fn()
    expect((await shared(fetchMock).sharedGrokSession())?.accessToken).toBe('at-90s')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refreshes an expired token and writes it back atomically, keeping every other entry and mode 0600', async () => {
    const original = store()
    await put(original)
    const fetchMock = vi.fn(async () => tokenResponse({ access_token: 'at-new', refresh_token: 'rt-new', expires_in: 3600, scope: 'openid api:access grok-cli:access' }))
    const session = await shared(fetchMock).sharedGrokSession()
    expect(session).toMatchObject({ accessToken: 'at-new', refreshToken: 'rt-new', expiresAt: NOW + 3_600_000 })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://auth.x.ai/oauth2/token')
    const form = new URLSearchParams(String(init.body))
    expect(form.get('grant_type')).toBe('refresh_token')
    expect(form.get('client_id')).toBe('b1a00492-073a-47ea-816f-4c329264a828')
    expect(form.get('refresh_token')).toBe('rt-old')

    const written = await get()
    expect(written.grok.accounts[KEY]).toMatchObject({ accessToken: 'at-new', refreshToken: 'rt-new', expiresAt: NOW + 3_600_000, scopes: 'openid api:access grok-cli:access', tokenEndpoint: 'https://auth.x.ai/oauth2/token', account: KEY })
    expect(written.grok.accounts['other@example.com']).toEqual((original.grok as any).accounts['other@example.com'])
    expect(written.grok.default).toBe(KEY)
    expect(written.claude).toEqual(original.claude)
    expect(written.futureKey).toEqual(original.futureKey)
    expect((await stat(storePath)).mode & 0o777).toBe(0o600)
    expect(await readdir(join(home, 'plugins', 'subscriptions'))).toEqual(['auth.json'])
    expect(await readFile(storePath, 'utf8')).toBe(JSON.stringify(written, null, 2))
  })

  it('keeps the old refresh token and scopes when the response omits them', async () => {
    await put(store())
    const fetchMock = vi.fn(async () => tokenResponse({ access_token: 'at-new', expires_in: 60 }))
    expect((await shared(fetchMock).refreshShared()).refreshToken).toBe('rt-old')
    const written = await get()
    expect(written.grok.accounts[KEY]).toMatchObject({ refreshToken: 'rt-old', scopes: 'openid api:access' })
  })

  it('takes a newer token another writer stored in the meantime, without a refresh call', async () => {
    await put(store({ accessToken: 'at-theirs', refreshToken: 'rt-theirs', expiresAt: NOW + 3_000_000 }))
    const fetchMock = vi.fn()
    const session = await shared(fetchMock).refreshShared()
    expect(session.accessToken).toBe('at-theirs')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('skips the write-back and prefers the stored session when the refresh token changed during our refresh', async () => {
    await put(store())
    const fetchMock = vi.fn(async () => {
      // Another writer refreshes while our request is in flight.
      await put(store({ accessToken: 'at-theirs', refreshToken: 'rt-theirs', expiresAt: NOW + 3_000_000 }))
      return tokenResponse({ access_token: 'at-ours', refresh_token: 'rt-ours', expires_in: 3600 })
    })
    const session = await shared(fetchMock).refreshShared()
    expect(session).toMatchObject({ accessToken: 'at-theirs', refreshToken: 'rt-theirs' })
    const written = await get()
    expect(written.grok.accounts[KEY]).toMatchObject({ accessToken: 'at-theirs', refreshToken: 'rt-theirs' })
  })

  it('on invalid_grant uses the stored session when its refresh token changed', async () => {
    await put(store())
    const fetchMock = vi.fn(async () => {
      await put(store({ accessToken: 'at-theirs', refreshToken: 'rt-theirs', expiresAt: NOW + 3_000_000 }))
      return tokenResponse({ error: 'invalid_grant', error_description: 'Invalid or unknown refresh token' }, 400)
    })
    expect((await shared(fetchMock).refreshShared()).accessToken).toBe('at-theirs')
  })

  it('on invalid_grant with the stored token unchanged fails clearly and leaves the file untouched', async () => {
    await put(store())
    const before = await readFile(storePath, 'utf8')
    const fetchMock = vi.fn(async () => tokenResponse({ error: 'invalid_grant', error_description: 'Invalid or unknown refresh token' }, 400))
    await expect(shared(fetchMock).refreshShared()).rejects.toThrow(SHARED_EXPIRED_MESSAGE)
    expect(SHARED_EXPIRED_MESSAGE).toBe('Grok login expired or was revoked: sign in again in Settings > Subscriptions')
    expect(await readFile(storePath, 'utf8')).toBe(before)
  })

  it('does not rewrite the file on other refresh errors', async () => {
    await put(store())
    const before = await readFile(storePath, 'utf8')
    const fetchMock = vi.fn(async () => tokenResponse({ error: 'server_error' }, 500))
    await expect(shared(fetchMock).refreshShared()).rejects.toThrow(/HTTP 500/)
    expect(await readFile(storePath, 'utf8')).toBe(before)
  })

  it('runs one refresh at a time per process', async () => {
    await put(store())
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    const fetchMock = vi.fn(async () => { await gate; return tokenResponse({ access_token: 'at-new', refresh_token: 'rt-new', expires_in: 3600 }) })
    const grok = shared(fetchMock)
    const calls = [grok.sharedGrokSession(), grok.sharedGrokSession(), grok.refreshShared()]
    await vi.waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(1) })
    release()
    const results = await Promise.all(calls)
    expect(results.map(row => row?.accessToken)).toEqual(['at-new', 'at-new', 'at-new'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('picks the only account when there is no usable default', async () => {
    const only = store()
    ;(only.grok as any).default = 'gone'
    delete (only.grok as any).accounts['other@example.com']
    await put(only)
    expect((await shared(vi.fn()).peek())?.email).toBe(KEY)
  })

  it('reports no shared login for several accounts without a default, and for a missing store', async () => {
    const many = store()
    delete (many.grok as any).default
    await put(many)
    expect(await shared(vi.fn()).peek()).toBeUndefined()
    await rm(storePath)
    expect(await shared(vi.fn()).sharedGrokSession()).toBeUndefined()
  })

  it('treats a malformed auth.json as no shared login and never overwrites it', async () => {
    await put('{ not json')
    const grok = shared(vi.fn())
    expect(await grok.peek()).toBeUndefined()
    expect(await grok.sharedGrokSession()).toBeUndefined()
    expect(await readFile(storePath, 'utf8')).toBe('{ not json')
  })

  it('only sends the refresh token to an xAI https endpoint', async () => {
    await put(store({ tokenEndpoint: 'https://evil.example/token' }))
    const fetchMock = vi.fn(async () => tokenResponse({ access_token: 'at-new', refresh_token: 'rt-new', expires_in: 3600 }))
    await shared(fetchMock).refreshShared()
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('https://auth.x.ai/oauth2/token')
  })
})

describe('SubscriptionManager with a shared Grok login', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  function managerOf(ownBlob: unknown, fetchMock: ReturnType<typeof vi.fn>) {
    const resolve = vi.fn(async () => (ownBlob === undefined ? undefined : { value: JSON.stringify(ownBlob) }))
    const ctx = { credentials: { resolve, set: vi.fn(), unset: vi.fn() } } as never
    vi.stubGlobal('fetch', fetchMock)
    return { manager: new SubscriptionManager(ctx, { home, now: () => NOW }), resolve, ctx }
  }
  const own = { accessToken: 'own-at', refreshToken: 'own-rt', expiresAt: Date.now() + 3_600_000, email: 'own@example.com', label: 'Grok', accountId: '' }

  it('reports the shared account with source "subscriptions", even when an own login exists', async () => {
    await put(store({ accessToken: 'at-fresh', expiresAt: NOW + 600_000 }))
    const { manager } = managerOf(own, vi.fn())
    expect(await manager.loginStatus('grok')).toEqual({ state: 'logged-in', email: KEY, source: 'subscriptions' })
  })

  it('falls back to the own login (source "own") when the subscriptions store has no Grok account', async () => {
    const { manager } = managerOf(own, vi.fn())
    expect(await manager.loginStatus('grok')).toEqual({ state: 'logged-in', email: 'own@example.com', source: 'own' })
    await put('garbage')
    expect(await manager.loginStatus('grok')).toEqual({ state: 'logged-in', email: 'own@example.com', source: 'own' })
    await put({ claude: {} })
    expect(await manager.loginStatus('grok')).toEqual({ state: 'logged-in', email: 'own@example.com', source: 'own' })
  })

  it('reports logged-out with neither, and leaves antigravity on its own blob', async () => {
    const { manager } = managerOf(undefined, vi.fn())
    expect(await manager.loginStatus('grok')).toEqual({ state: 'logged-out' })
    await put(store())
    expect(await manager.loginStatus('antigravity')).toEqual({ state: 'logged-out' })
    const { manager: withOwn } = managerOf({ ...own, email: 'g@example.com' }, vi.fn())
    expect(await withOwn.loginStatus('antigravity')).toEqual({ state: 'logged-in', email: 'g@example.com', source: 'own' })
  })

  it('generates with the shared token and never touches the own credential', async () => {
    await put(store({ accessToken: 'at-fresh', expiresAt: NOW + 600_000 }))
    const fetchMock = vi.fn(async () => tokenResponse({ data: [{ b64_json: Buffer.from('x').toString('base64') }] }))
    const { manager, resolve } = managerOf(own, fetchMock)
    await manager.generate({ vendor: 'grok', prompt: 'a cat' })
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer at-fresh')
    expect(resolve).not.toHaveBeenCalled()
  })

  it('without a subscriptions store the own blob path is unchanged', async () => {
    const fetchMock = vi.fn(async () => tokenResponse({ data: [{ b64_json: Buffer.from('x').toString('base64') }] }))
    const { manager } = managerOf(own, fetchMock)
    await manager.generate({ vendor: 'grok', prompt: 'a cat' })
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer own-at')
  })

  it('a malformed subscriptions file falls back to the own blob without throwing or overwriting', async () => {
    await put('{ nope')
    const fetchMock = vi.fn(async () => tokenResponse({ data: [{ b64_json: Buffer.from('x').toString('base64') }] }))
    const { manager } = managerOf(own, fetchMock)
    await manager.generate({ vendor: 'grok', prompt: 'a cat' })
    expect(await readFile(storePath, 'utf8')).toBe('{ nope')
  })

  it('explains an invalid_grant on the own blob instead of showing the raw token error', async () => {
    const fetchMock = vi.fn(async () => tokenResponse({ error: 'invalid_grant', error_description: 'Invalid or unknown refresh token' }, 400))
    const { manager } = managerOf({ ...own, expiresAt: Date.now() - 1000 }, fetchMock)
    await expect(manager.generate({ vendor: 'grok', prompt: 'a cat' })).rejects.toThrow(GROK_OWN_EXPIRED_MESSAGE)
    expect(GROK_OWN_EXPIRED_MESSAGE).toBe('Grok login expired: sign in again (Studio settings) or sign in to Grok in Settings > Subscriptions to share that login')
  })

  it('an expired shared login surfaces the Subscriptions sign-in message', async () => {
    await put(store())
    const fetchMock = vi.fn(async () => tokenResponse({ error: 'invalid_grant' }, 400))
    const { manager } = managerOf(own, fetchMock)
    await expect(manager.generate({ vendor: 'grok', prompt: 'a cat' })).rejects.toThrow(SHARED_EXPIRED_MESSAGE)
  })

  it('sign-out only clears the own credential, never the subscriptions file', async () => {
    await put(store())
    const before = await readFile(storePath, 'utf8')
    const { manager, ctx } = managerOf(own, vi.fn())
    await manager.logout('grok')
    expect((ctx as any).credentials.unset).toHaveBeenCalledTimes(1)
    expect(await readFile(storePath, 'utf8')).toBe(before)
  })
})

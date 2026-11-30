// jsdom harness for the Gallery: a fake host (GET /assets with cursor paging, /scopes, detail, lineage…) behind a stubbed fetch,
// element sizes (jsdom has no layout) and a ResizeObserver that reports them.
import { vi } from 'vitest'
import type { AssetRecord, Scopes } from '../../../src/client/workbench/types.js'

export const NOW = new Date(2026, 10, 30, 12).getTime()

export function makeAssets(n: number, over: (i: number) => Partial<AssetRecord> = () => ({})): AssetRecord[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `a${String(i).padStart(4, '0')}`, sha256: 'x', kind: 'image', ext: 'png', mime: 'image/png', bytes: 1000, width: 100 * (1 + (i % 4)), height: 100 * (1 + ((i + 1) % 3)),
    createdAt: NOW - Math.floor(i / 12) * 86_400_000 - i * 1000, source: 'generated', favorite: false, tags: [], prompt: `prompt ${String(i)}`, modelId: 'google:nano', provider: 'google', ...over(i),
  } as AssetRecord))
}

export interface FakeHost {
  calls: string[]
  assetsCalls: URLSearchParams[]
  assets: AssetRecord[]
  scopes: Scopes
  chat: Record<string, { id: string; title?: string } | undefined>
  deleted: string[]
}

export function installHost(assets: AssetRecord[], options: { scopes?: Scopes; chat?: FakeHost['chat']; failAssets?: boolean } = {}): FakeHost {
  const host: FakeHost = {
    calls: [], assetsCalls: [], assets, deleted: [], chat: options.chat ?? {},
    scopes: options.scopes ?? { sessions: [{ id: 's1', title: 'Spring', workspaceRoot: '/w/myah', count: 12, lastAt: 1 }], workspaces: [{ root: '/w/myah', title: 'myah', count: 52, lastAt: 1 }], noSession: 3 },
  }
  const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost')
    const path = url.pathname.replace('/plugins/dsh-studio/v2', '')
    host.calls.push(`${init?.method ?? 'GET'} ${path}${url.search}`)
    if (path === '/assets') {
      host.assetsCalls.push(url.searchParams)
      if (options.failAssets === true) return Promise.resolve(json({ error: 'boom', message: 'boom' }, 500))
      const p = url.searchParams
      let list = host.assets.filter((a) => !host.deleted.includes(a.id))
      if (p.get('session') !== null) list = list.filter((a) => a.sessionId === p.get('session'))
      if (p.get('workspace') !== null) list = list.filter((a) => a.workspaceRoot === p.get('workspace'))
      const skip = (p.get('excludeTags') ?? '').split(',').filter(Boolean)
      if (skip.length > 0) list = list.filter((a) => !a.tags.some((t) => skip.includes(t)))
      if (p.get('kind') !== null) list = list.filter((a) => a.kind === p.get('kind'))
      if (p.get('sort') === 'oldest') list = [...list].reverse()
      const limit = Number(p.get('limit') ?? 60)
      const start = p.get('before') === null ? 0 : list.findIndex((a) => `${String(a.createdAt)}:${a.id}` === p.get('before'))
      const page = list.slice(start, start + limit)
      const next = list[start + limit]
      return Promise.resolve(json({ items: page, total: list.length, ...(next === undefined ? {} : { nextBefore: `${String(next.createdAt)}:${next.id}` }) }))
    }
    if (path === '/scopes') return Promise.resolve(json(host.scopes))
    if (path === '/tags') return Promise.resolve(json({ tags: [{ tag: 'spring', count: 2 }] }))
    if (path === '/collections') return Promise.resolve(json({ collections: [{ id: 'c1', name: 'Hero shots', count: 1 }] }))
    if (path === '/stats') return Promise.resolve(json({ count: host.assets.length, bytes: 123456, images: host.assets.length, videos: 0 }))
    if (path === '/models') return Promise.resolve(json({ models: [{ id: 'google:nano', label: 'Nano Banana' }] }))
    if (path === '/providers') return Promise.resolve(json({ providers: [] }))
    const m = /^\/assets\/([^/]+)(?:\/([a-z]+))?$/.exec(path)
    if (m !== null) {
      const asset = host.assets.find((a) => a.id === m[1])
      if (m[2] === 'lineage') return Promise.resolve(json({ nodes: asset === undefined ? [] : [asset], edges: [] }))
      if (init?.method === 'DELETE') { host.deleted.push(m[1]!); return Promise.resolve(json({ ok: true })) }
      if (init?.method === 'PATCH') return Promise.resolve(json({ asset }))
      if (asset === undefined) return Promise.resolve(json({ error: 'not-found' }, 404))
      const chat = asset.sessionId === undefined ? undefined : host.chat[asset.sessionId] ?? { id: asset.sessionId }
      return Promise.resolve(json({ asset, parents: [], children: [], collections: [], ...(chat === undefined ? {} : { chat }) }))
    }
    return Promise.resolve(json({}))
  }))
  return host
}

/** jsdom has no layout: give every element the size the grid measures. */
export function installLayout(width = 1000, height = 800): () => void {
  const w = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
  const h = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight')
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => width })
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => height })
  return () => {
    if (w !== undefined) Object.defineProperty(HTMLElement.prototype, 'clientWidth', w); else delete (HTMLElement.prototype as unknown as Record<string, unknown>)['clientWidth']
    if (h !== undefined) Object.defineProperty(HTMLElement.prototype, 'clientHeight', h); else delete (HTMLElement.prototype as unknown as Record<string, unknown>)['clientHeight']
  }
}

export const flush = async (times = 6): Promise<void> => { const { act } = await import('react'); for (let i = 0; i < times; i++) await act(async () => { await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)) }) }

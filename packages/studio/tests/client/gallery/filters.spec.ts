import { describe, expect, it } from 'vitest'
import { effectiveScope, filtersToQuery, hasNarrowing, scopeAvailability, scopeSegmentCounts } from '../../../src/client/gallery/filters.js'
import type { GalleryFilters, Scope } from '../../../src/client/page/studio-store.js'

const base: GalleryFilters = { scope: 'all', sort: 'newest', size: 200 }
const bridge: Scope = { source: 'bridge', sessionId: 's1', sessionTitle: 'Spring', workspaceRoot: '/w/myah', workspaceTitle: 'myah' }

describe('scope availability', () => {
  it('needs a chat for "This session" and its workspace for "This workspace"', () => {
    expect(scopeAvailability(bridge)).toEqual({ session: true, workspace: true })
    expect(scopeAvailability({ source: 'none' })).toMatchObject({ session: false, workspace: false, sessionWhy: 'none', workspaceWhy: 'none' })
    expect(scopeAvailability({ source: 'bridge', sessionId: 's9' })).toMatchObject({ session: true, workspace: false, workspaceWhy: 'no-workspace' })
  })
  it('"No session" (picked, no id) disables both with its own reason', () => {
    expect(scopeAvailability({ source: 'picked' })).toMatchObject({ session: false, workspace: false, sessionWhy: 'no-session', workspaceWhy: 'no-session' })
  })
  it('a persisted choice the scope cannot satisfy falls back to All sessions', () => {
    expect(effectiveScope('session', bridge)).toBe('session')
    expect(effectiveScope('session', { source: 'none' })).toBe('all')
    expect(effectiveScope('workspace', { source: 'picked' })).toBe('all')
  })
})

describe('filters → GET /assets query', () => {
  it('maps the scope to session / workspace / noSession', () => {
    expect(filtersToQuery(base, bridge)).toEqual({ sort: 'newest' })
    expect(filtersToQuery({ ...base, scope: 'session' }, bridge)).toEqual({ sort: 'newest', session: 's1' })
    expect(filtersToQuery({ ...base, scope: 'workspace' }, bridge)).toEqual({ sort: 'newest', workspace: '/w/myah' })
    expect(filtersToQuery(base, bridge, { noSession: true })).toEqual({ sort: 'newest', noSession: true })
    // an unavailable scope never produces an id
    expect(filtersToQuery({ ...base, scope: 'session' }, { source: 'none' })).toEqual({ sort: 'newest' })
  })
  it('noSession only applies to All sessions; a pinned workspace wins over the scope', () => {
    expect(filtersToQuery({ ...base, scope: 'session' }, bridge, { noSession: true })).toEqual({ sort: 'newest', session: 's1' })
    expect(filtersToQuery({ ...base, scope: 'session' }, bridge, { pinWorkspace: { root: '/w/other', title: 'other' } })).toEqual({ sort: 'newest', workspace: '/w/other' })
  })
  it('passes kind, favourite, model, q (trimmed), sort and the local tag / collection through', () => {
    const q = filtersToQuery({ ...base, kind: 'video', favorite: true, model: 'google:nano', q: '  deer ', sort: 'oldest' }, bridge, { tag: 'spring', collection: 'c1' })
    expect(q).toEqual({ sort: 'oldest', kind: 'video', favorite: true, model: 'google:nano', q: 'deer', tag: 'spring', collection: 'c1' })
    expect(hasNarrowing(q)).toBe(true)
    expect(hasNarrowing(filtersToQuery({ ...base, scope: 'session' }, bridge))).toBe(false)
  })
})

describe('scope counts', () => {
  const scopes = { sessions: [{ id: 's1', title: 'a', count: 12, lastAt: 1, workspaceRoot: '/w/myah' }, { id: 's2', title: 'b', count: 40, lastAt: 1 }], workspaces: [{ root: '/w/myah', title: 'myah', count: 52, lastAt: 1 }], noSession: 96 }
  it('All = every session + no-session items; workspace and session come from the scope', () => {
    expect(scopeSegmentCounts(scopes, bridge)).toEqual({ all: 148, workspace: 52, session: 12 })
    expect(scopeSegmentCounts(scopes, { source: 'none' })).toEqual({ all: 148 })
    expect(scopeSegmentCounts(scopes, { ...bridge, sessionId: 'gone', workspaceRoot: '/w/myah/' })).toEqual({ all: 148, workspace: 52, session: 0 })
    expect(scopeSegmentCounts(undefined, bridge)).toBeUndefined()
  })
})

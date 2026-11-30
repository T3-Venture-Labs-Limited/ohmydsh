import { describe, expect, it } from 'vitest'
import { DELETED_CHAT, compactAgo, deriveScope, scopeCounts, scopeTitle, normalisePath, parseStoredSession, recentSessionGroups, workspaceOf } from '../../../src/client/page/scope-resolve.js'

const byId = {
  a: { id: 'a', displayTitle: 'Spring visuals', cwd: '/w/myah/', updatedAt: 3000 },
  b: { id: 'b', displayTitle: 'Landing hero', cwd: '/w/myah', updatedAt: 2000 },
  c: { id: 'c', displayTitle: 'Studio redesign', cwd: '/w/ohmydsh', updatedAt: 1000, running: true },
  d: { id: 'd', displayTitle: 'blank', cwd: '/w/myah', updatedAt: 4000, blank: true },
  e: { id: 'e', displayTitle: 'child', cwd: '/w/myah', updatedAt: 5000, origin: 'subagent' },
  f: { id: 'f', displayTitle: 'no cwd', updatedAt: 500 },
}
const workspaces = [{ path: '/w/myah', title: 'myah', sessionIds: ['a', 'b'] }, { path: '/w/ohmydsh', title: 'ohmydsh', sessionIds: ['c'] }]

describe('scope resolution', () => {
  it('normalises paths', () => { expect(normalisePath('/w/a///')).toBe('/w/a'); expect(normalisePath('/')).toBe('/') })

  it('finds a session workspace by cwd, membership, or basename', () => {
    expect(workspaceOf('a', byId.a, workspaces)).toEqual({ root: '/w/myah', title: 'myah' })
    expect(workspaceOf('x', { id: 'x', cwd: '/other/proj' }, workspaces)).toEqual({ root: '/other/proj', title: 'proj' })
    expect(workspaceOf('f', byId.f, [{ path: '/q', title: 'q', sessionIds: ['f'] }])).toEqual({ root: '/q', title: 'q' })
    expect(workspaceOf('z', undefined, [])).toEqual({})
  })

  it('derives titles and workspace for the scope', () => {
    expect(deriveScope('a', { byId }, { items: workspaces })).toEqual({ sessionTitle: 'Spring visuals', workspaceRoot: '/w/myah', workspaceTitle: 'myah' })
    expect(deriveScope('unknown', { byId }, { items: workspaces })).toEqual({})
  })

  it('groups recent chats by workspace, newest first, skipping blanks and subagents', () => {
    const groups = recentSessionGroups({ ids: ['a', 'b', 'c', 'd', 'e', 'f'], byId }, { items: workspaces })
    expect(groups.map((g) => [g.title, g.sessions.map((s) => s.id)])).toEqual([['myah', ['a', 'b']], ['ohmydsh', ['c']], ['No workspace', ['f']]])
    expect(groups[1]!.sessions[0]!.running).toBe(true)
  })

  it('always includes the current session even beyond the limit', () => {
    const groups = recentSessionGroups({ ids: ['a', 'b', 'c'], byId }, { items: workspaces }, { limit: 1, currentId: 'c' })
    expect(groups.flatMap((g) => g.sessions.map((s) => s.id)).sort()).toEqual(['c'])
  })

  it('lists the current chat even when it is a blank draft', () => {
    const groups = recentSessionGroups({ ids: ['a', 'd'], byId }, { items: workspaces }, { currentId: 'd' })
    expect(groups.flatMap((g) => g.sessions.map((s) => s.id)).sort()).toEqual(['a', 'd'])
  })

  it('formats compact ages', () => {
    const now = 1_000_000_000
    expect(compactAgo(now - 10_000, now)).toBe('now')
    expect(compactAgo(now - 120_000, now)).toBe('2m')
    expect(compactAgo(now - 3_600_000 * 3, now)).toBe('3h')
    expect(compactAgo(now - 86_400_000 * 2, now)).toBe('2d')
    expect(compactAgo(0, now)).toBe('')
  })
})

describe('the dsh.sessions.current fallback', () => {
  it('reads a bare id, a JSON string, and object envelopes', () => {
    expect(parseStoredSession('abc-123')).toBe('abc-123')
    expect(parseStoredSession('"abc"')).toBe('abc')
    expect(parseStoredSession('{"sessionId":"s1"}')).toBe('s1')
    expect(parseStoredSession('{"state":{"sessionId":"s2"}}')).toBe('s2')
    expect(parseStoredSession('{"value":{"data":{"sessionId":"s3"}}}')).toBe('s3')
  })
  it('returns undefined for nothing usable', () => {
    for (const raw of [null, undefined, '', '{}', '{"subagentAddress":"x"}', '[]', 'null']) expect(parseStoredSession(raw as never)).toBeUndefined()
  })
})

describe('GET /scopes integration', () => {
  const scopes = { sessions: [{ id: 'a', title: 'Spring visuals', count: 12 }, { id: 'gone', title: 'Untitled session', count: 3 }], workspaces: [{ root: '/w/myah/', title: 'myah', count: 52 }], noSession: 4 }

  it('indexes counts by id and normalised workspace root', () => {
    expect(scopeCounts(scopes)).toEqual({ sessions: { a: 12, gone: 3 }, workspaces: { '/w/myah': 52 }, noSession: 4 })
    expect(scopeCounts(undefined)).toBeUndefined()
  })

  it('labels the host placeholder for a missing chat "Deleted chat"', () => {
    expect(scopeTitle('Untitled session')).toBe(DELETED_CHAT)
    expect(scopeTitle('')).toBe(DELETED_CHAT)
    expect(scopeTitle(undefined)).toBe(DELETED_CHAT)
    expect(scopeTitle('Real title')).toBe('Real title')
  })

  it('puts counts on rows and groups', () => {
    const groups = recentSessionGroups({ ids: ['a', 'b', 'c'], byId }, { items: workspaces }, { counts: scopeCounts(scopes) })
    expect(groups[0]).toMatchObject({ title: 'myah', count: 52 })
    expect(groups[0]!.sessions.find((s) => s.id === 'a')?.count).toBe(12)
    expect(groups[0]!.sessions.find((s) => s.id === 'b')?.count).toBeUndefined()
    expect(groups[1]!.count).toBeUndefined()
  })
})

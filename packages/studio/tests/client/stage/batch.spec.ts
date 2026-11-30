import { describe, expect, it } from 'vitest'
import { assetMode, batchAspect, isResultFor as belongsIn, deriveBatch, etaLabel, etaSeconds, fitTiles, gridShape, parseAspect, pruneBatch, ratioLabel, requestedCount, scopeQuery, agoLabel, clock } from '../../../src/client/stage/batch.js'
import type { JobView } from '../../../src/client/workbench/types.js'

const job = (over: Partial<JobView>): JobView => ({ id: 'j1', state: 'queued', op: 'generate', modelId: 'grok-sub:m', provider: 'grok-sub' as never, createdAt: 1, updatedAt: 1, assetIds: [], origin: 'ui', attempt: 1, ...over })

describe('stage batch state machine', () => {
  it('nothing on the stage is empty; known ids with no record yet are loading', () => {
    expect(deriveBatch({ jobIds: [], assetIds: [], jobs: {} }).phase).toBe('empty')
    expect(deriveBatch({ jobIds: ['j1'], assetIds: [], jobs: {} }).phase).toBe('loading')
  })

  it('queued → running → done, with placeholders for results still to come', () => {
    const queued = deriveBatch({ jobIds: ['j1'], assetIds: [], jobs: { j1: job({ state: 'queued' }) }, counts: { j1: 4 } })
    expect(queued).toMatchObject({ phase: 'active', total: 4, assetIds: [] })
    const running = deriveBatch({ jobIds: ['j1'], assetIds: [], jobs: { j1: job({ state: 'running', progress: 0.5 }) }, counts: { j1: 4 } })
    expect(running).toMatchObject({ phase: 'active', total: 4, progress: 0.5 })
    const partial = deriveBatch({ jobIds: ['j1'], assetIds: [], jobs: { j1: job({ state: 'running', assetIds: ['a1', 'a2'] }) }, counts: { j1: 4 } })
    expect(partial).toMatchObject({ phase: 'active', total: 4, assetIds: ['a1', 'a2'] })
    const done = deriveBatch({ jobIds: ['j1'], assetIds: [], jobs: { j1: job({ state: 'succeeded', assetIds: ['a1', 'a2', 'a3', 'a4'] }) }, counts: { j1: 4 } })
    expect(done).toMatchObject({ phase: 'done', total: 4, active: [] })
  })

  it('failed, needs_attention and canceled jobs without results end in their own phase; partial failure keeps the results', () => {
    expect(deriveBatch({ jobIds: ['j1'], assetIds: [], jobs: { j1: job({ state: 'failed', error: { kind: 'x', message: 'boom' } }) } }).phase).toBe('failed')
    expect(deriveBatch({ jobIds: ['j1'], assetIds: [], jobs: { j1: job({ state: 'needs_attention' }) } }).phase).toBe('attention')
    expect(deriveBatch({ jobIds: ['j1'], assetIds: [], jobs: { j1: job({ state: 'canceled' }) } }).phase).toBe('canceled')
    const mixed = deriveBatch({ jobIds: ['j1', 'j2'], assetIds: [], jobs: { j1: job({ state: 'succeeded', assetIds: ['a1'] }), j2: job({ id: 'j2', state: 'failed' }) } })
    expect(mixed.phase).toBe('done')
    expect(mixed.problems.map((j) => j.id)).toEqual(['j2'])
  })

  it('assets picked from the rail (no job) are a done batch; store ids and job assets merge without duplicates', () => {
    expect(deriveBatch({ jobIds: [], assetIds: ['a1'], jobs: {} })).toMatchObject({ phase: 'done', assetIds: ['a1'] })
    expect(deriveBatch({ jobIds: ['j1'], assetIds: ['a2', 'a1'], jobs: { j1: job({ state: 'succeeded', assetIds: ['a1'] }) } }).assetIds).toEqual(['a1', 'a2'])
  })

  it('pruneBatch drops deleted assets; a settled batch with none left is empty', () => {
    const view = deriveBatch({ jobIds: [], assetIds: ['a1', 'a2'], jobs: {} })
    expect(pruneBatch(view, new Set(['a1'])).assetIds).toEqual(['a2'])
    expect(pruneBatch(view, new Set(['a1', 'a2'])).phase).toBe('empty')
    expect(pruneBatch(view, new Set())).toBe(view)
  })
})

describe('tile geometry', () => {
  it('grid shape by count: 1 single, 2 side by side, 3-4 two by two, more three columns', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => gridShape(n))).toEqual([
      { cols: 1, rows: 1 }, { cols: 2, rows: 1 }, { cols: 2, rows: 2 }, { cols: 2, rows: 2 }, { cols: 3, rows: 2 }, { cols: 3, rows: 2 }, { cols: 3, rows: 3 },
    ])
  })

  it('fits 2×2 tiles of 3:2 into a 1000×700 box without overflowing it (the design: ~408×272 tiles)', () => {
    const fit = fitTiles({ width: 840, height: 568, count: 4, ar: 3 / 2, gap: 12 })
    expect(fit.cols).toBe(2); expect(fit.rows).toBe(2)
    expect(fit.tileW).toBeGreaterThan(400); expect(fit.tileW).toBeLessThanOrEqual(414)
    expect(fit.cols * fit.tileW + 12).toBeLessThanOrEqual(840)
    expect(fit.rows * fit.tileH + 12).toBeLessThanOrEqual(568)
    expect(Math.abs(fit.tileW / fit.tileH - 1.5)).toBeLessThan(0.02)
  })

  it('a single result takes the whole box (limited by whichever side is tighter); side by side splits the width', () => {
    const one = fitTiles({ width: 900, height: 500, count: 1, ar: 3 / 2 })
    expect(one.tileH).toBe(500); expect(one.tileW).toBe(750)
    const wide = fitTiles({ width: 600, height: 800, count: 1, ar: 3 / 2 })
    expect(wide.tileW).toBe(600)
    const two = fitTiles({ width: 900, height: 800, count: 2, ar: 1, gap: 12 })
    expect(two.tileW).toBe(444)
  })

  it('never shrinks below a usable size, even in a tiny box', () => {
    expect(fitTiles({ width: 40, height: 30, count: 4, ar: 1 }).tileW).toBeGreaterThanOrEqual(96)
  })
})

describe('aspect, count, eta, time', () => {
  it('parses ratios and sizes; ignores auto', () => {
    expect(parseAspect('3:2')).toBeCloseTo(1.5); expect(parseAspect('1536x1024')).toBeCloseTo(1.5); expect(parseAspect('16:9')).toBeCloseTo(16 / 9)
    expect(parseAspect('auto')).toBeUndefined(); expect(parseAspect(undefined)).toBeUndefined(); expect(parseAspect('0:1')).toBeUndefined()
  })
  it('labels pixel sizes with the nearest common ratio', () => {
    expect(ratioLabel(1536, 1024)).toBe('3:2'); expect(ratioLabel(1280, 720)).toBe('16:9'); expect(ratioLabel(1024, 1024)).toBe('1:1'); expect(ratioLabel(1000, 1210)).toBe('1:1.2')
  })
  it('batch aspect: first asset pixels, then the request params, then the fallback', () => {
    expect(batchAspect([{ width: 100, height: 50 }], { aspect_ratio: '1:1' }, 1)).toBe(2)
    expect(batchAspect([undefined], { aspect_ratio: '16:9' }, 1)).toBeCloseTo(16 / 9)
    expect(batchAspect([], undefined, 1.25)).toBe(1.25)
  })
  it('requested count reads n / num_images / count, clamped', () => {
    expect(requestedCount({ n: 4 })).toBe(4); expect(requestedCount({ num_images: 2 })).toBe(2); expect(requestedCount({})).toBe(1); expect(requestedCount({ n: 99 })).toBe(12); expect(requestedCount(undefined)).toBe(1)
  })
  it('ETA extrapolates from progress and elapsed time, and words it as seconds or minutes', () => {
    expect(etaSeconds({ state: 'running', progress: 0.5, startedAt: 0, createdAt: 0 }, 20_000)).toBe(20)
    expect(etaSeconds({ state: 'running', progress: 0, startedAt: 0, createdAt: 0 }, 20_000)).toBeUndefined()
    expect(etaLabel(20)).toBe('about 20 s left'); expect(etaLabel(125)).toBe('about 2 min left'); expect(etaLabel(125, true)).toBe('About 2 min left'); expect(etaLabel(undefined)).toBe('This can take a few minutes')
  })
  it('time ago and clock', () => {
    expect(agoLabel(1000, 5000)).toBe('Just now'); expect(agoLabel(0, 120_000)).toBe('2 min ago'); expect(agoLabel(0, 3 * 3_600_000)).toBe('3 h ago')
    expect(clock(2)).toBe('0:02'); expect(clock(75.4)).toBe('1:15'); expect(clock(Number.NaN)).toBe('0:00')
  })
})

describe('scope + mode', () => {
  it('scope → asset query: session, "No session", workspace, everything', () => {
    expect(scopeQuery({ source: 'bridge', sessionId: 's1', workspaceRoot: '/w' })).toEqual({ session: 's1' })
    expect(scopeQuery({ source: 'picked' })).toEqual({ noSession: true })
    expect(scopeQuery({ source: 'picked', workspaceRoot: '/w' })).toEqual({ noSession: true })
    expect(scopeQuery({ source: 'none', workspaceRoot: '/w' })).toEqual({ workspace: '/w' })
    expect(scopeQuery({ source: 'none' })).toEqual({})
  })
  it('an asset belongs on the stage of the mode whose operation made it; imports never do', () => {
    expect(assetMode({ op: 'generate', kind: 'image' })).toBe('image'); expect(assetMode({ op: 'animate', kind: 'video' })).toBe('video'); expect(assetMode({ op: 'upscale', kind: 'image' })).toBe('enhance')
    expect(belongsIn({ op: 'generate', kind: 'image', source: 'generated' }, 'image')).toBe(true)
    expect(belongsIn({ op: 'edit', kind: 'image', source: 'generated' }, 'image')).toBe(false)
    expect(belongsIn({ kind: 'image', source: 'import' }, 'image')).toBe(false)
    expect(belongsIn({ op: 'generate', kind: 'image', source: 'generated', deletedAt: 1 }, 'image')).toBe(false)
  })
})

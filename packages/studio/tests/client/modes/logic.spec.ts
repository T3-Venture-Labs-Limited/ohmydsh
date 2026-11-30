// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { describe, expect, it } from 'vitest'
import { canvasSize, expandScale, isPadded, NO_PAD, padProblem, padTotal, setSide, snapPad } from '../../../src/client/modes/expand.js'
import { isTyping, paletteKey, steppedBrush, toolForKey, workSize } from '../../../src/client/modes/mask-painter.js'
import { DRIFT_SECONDS, SyncGroup, needsResync, type VideoLike } from '../../../src/client/modes/sync.js'
import { computeVersions, scaleLabel, versionLabel } from '../../../src/client/modes/versions.js'
import { FIT, clampPan, compareSize, fitInside, percentOf, transformOf, wheelFactor, zoomBy, zoomForActualSize, zoomForPercent, zoomTo, panBy } from '../../../src/client/modes/zoom.js'
import type { AssetEdge, AssetRecord } from '../../../src/client/workbench/types.js'

const rec = (id: string, over: Partial<AssetRecord> = {}): AssetRecord => ({ id, sha256: id, kind: 'image', ext: 'png', mime: 'image/png', bytes: 1, createdAt: 1, source: 'generated', favorite: false, tags: [], ...over })
const edge = (childId: string, parentId: string, role: AssetEdge['role'] = 'source'): AssetEdge => ({ childId, parentId, role, ord: 0 })

describe('zoom math', () => {
  const frame = { width: 400, height: 300 }
  it('zooming keeps the point under the anchor fixed and pan covers the frame', () => {
    const v = zoomTo(FIT, 2, { x: 100, y: 100 }, frame)
    expect(v.zoom).toBe(2)
    // the picture point under (100,100) before: (100,100); after: (100 - x)/2 must still be 100 → x = -100
    expect(v.x).toBe(-100); expect(v.y).toBe(-100)
    const far = clampPan({ zoom: 2, x: 50, y: -999 }, frame)
    expect(far.x).toBe(0); expect(far.y).toBe(-300)
  })
  it('clamps the zoom to 1-16 and returns to FIT exactly at 1', () => {
    expect(zoomBy(FIT, 100, { x: 0, y: 0 }, frame).zoom).toBe(16)
    const z = zoomTo(FIT, 4, { x: 200, y: 150 }, frame)
    expect(zoomTo(z, 1, { x: 10, y: 10 }, frame)).toEqual(FIT)
    expect(zoomBy(FIT, 0.2, { x: 0, y: 0 }, frame)).toEqual(FIT)
  })
  it('panning does nothing at fit and is clamped when zoomed', () => {
    expect(panBy(FIT, 50, 50, frame)).toEqual(FIT)
    const v = zoomTo(FIT, 2, { x: 0, y: 0 }, frame)
    expect(panBy(v, -999, -999, frame)).toEqual({ zoom: 2, x: -400, y: -300 })
    expect(panBy(v, 40, 40, frame)).toEqual({ zoom: 2, x: 0, y: 0 })
  })
  it('real size: 100% is one picture pixel per screen pixel', () => {
    // a 3072 px picture shown 768 px wide: 100% is zoom 4
    expect(zoomForActualSize(3072, 768)).toBe(4)
    expect(zoomForPercent(100, 3072, 768)).toBe(4)
    expect(zoomForPercent(50, 3072, 768)).toBe(2)
    expect(percentOf(4, 3072, 768)).toBe(100)
    expect(percentOf(1, 3072, 768)).toBe(25)
    // a small picture can never zoom below fit
    expect(zoomForPercent(50, 400, 800)).toBe(1)
  })
  it('wheel: scrolling up zooms in, a pinch is finer than a notch', () => {
    expect(wheelFactor(-100, false)).toBeGreaterThan(1)
    expect(wheelFactor(100, false)).toBeLessThan(1)
    expect(Math.abs(Math.log(wheelFactor(-10, true)))).toBeGreaterThan(Math.abs(Math.log(wheelFactor(-10, false))))
  })
  it('transformOf is none at fit, translate + scale otherwise', () => {
    expect(transformOf(FIT)).toBe('none')
    expect(transformOf({ zoom: 2, x: -10, y: -20 })).toBe('translate(-10px, -20px) scale(2)')
  })
  it('fitInside and compareSize size the frame group per view mode', () => {
    expect(fitInside({ width: 800, height: 300 }, 2)).toEqual({ width: 600, height: 300 })
    expect(compareSize('slider', { width: 800, height: 300 }, 2)).toMatchObject({ width: 600, height: 300 })
    const sbs = compareSize('side-by-side', { width: 800, height: 324 }, 2, { gap: 12, captionHeight: 24 })
    expect(sbs.pane).toEqual({ width: 394, height: 197 }) // limited by the width: (800-12)/2 = 394
    expect(sbs.width).toBe(394 * 2 + 12)
    expect(sbs.height).toBe(197 + 24)
  })
})

describe('expand maths', () => {
  it('snaps to 8 px, clamps per side and to the 8192 canvas', () => {
    expect(snapPad(13)).toBe(16); expect(snapPad(-5)).toBe(0)
    expect(setSide(NO_PAD, 'right', 300, 1024, 768).right).toBe(304)
    expect(setSide(NO_PAD, 'left', 99999, 1024, 768).left).toBe(4096)
    // 8192 - 6144 - 1024 = 1024 room left for the second side
    expect(setSide({ ...NO_PAD, left: 1024 }, 'right', 4000, 6144, 768).right).toBe(1024)
    const same = setSide(NO_PAD, 'top', 0, 100, 100)
    expect(same).toBe(NO_PAD)
  })
  it('totals, canvas size and problems', () => {
    const pad = { top: 0, right: 256, bottom: 0, left: 256 }
    expect(padTotal(pad)).toBe(512); expect(isPadded(pad)).toBe(true); expect(isPadded(NO_PAD)).toBe(false)
    expect(canvasSize(1024, 768, pad)).toEqual({ width: 1536, height: 768 })
    expect(padProblem(NO_PAD, 100, 100)).toBe('none')
    expect(padProblem({ ...NO_PAD, right: 4096, left: 4096 }, 1024, 100)).toBe('too-big')
    expect(padProblem(pad, 1024, 768)).toBeUndefined()
  })
  it('scale fits the grown canvas with room for the handles', () => {
    const s = expandScale(1000, 500, NO_PAD, { width: 1000, height: 700 }, 50)
    expect(s).toBeCloseTo(0.9) // (1000-100)/1000
    expect(expandScale(1000, 500, { top: 0, right: 1000, bottom: 0, left: 0 }, { width: 1000, height: 700 }, 50)).toBeCloseTo(0.45)
  })
})

describe('mask painter helpers', () => {
  it('works at most 1536 px on the long side and keeps the ratio', () => {
    expect(workSize(1024, 768)).toMatchObject({ width: 1024, height: 768, scale: 1 })
    const big = workSize(6144, 4096)
    expect(big.width).toBe(1536); expect(big.height).toBe(1024)
  })
  it('palette keys: B E X tools, [ ] brush, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, nothing with other modifiers', () => {
    const k = (key: string, mods: Partial<KeyboardEvent> = {}) => paletteKey({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods })
    expect(k('b')).toEqual({ type: 'tool', tool: 'brush' })
    expect(k('E')).toEqual({ type: 'tool', tool: 'eraser' })
    expect(k('x')).toEqual({ type: 'tool', tool: 'expand' })
    expect(k('[')).toEqual({ type: 'brush', direction: -1 })
    expect(k(']')).toEqual({ type: 'brush', direction: 1 })
    expect(k('z', { ctrlKey: true })).toEqual({ type: 'undo' })
    expect(k('z', { metaKey: true })).toEqual({ type: 'undo' })
    expect(k('z', { ctrlKey: true, shiftKey: true })).toEqual({ type: 'redo' })
    expect(k('y', { ctrlKey: true })).toEqual({ type: 'redo' })
    expect(k('b', { ctrlKey: true })).toBeNull()
    expect(k('b', { altKey: true })).toBeNull()
    expect(k('q')).toBeNull()
    expect(toolForKey('B')).toBe('brush')
  })
  it('brush steps by ~15 % (at least 2 px) inside 4-200', () => {
    expect(steppedBrush(24, 1, 4, 200)).toBe(28); expect(steppedBrush(24, -1, 4, 200)).toBe(20)
    expect(steppedBrush(8, 1, 4, 200)).toBe(10); expect(steppedBrush(5, -1, 4, 200)).toBe(4)
    expect(steppedBrush(199, 1, 4, 200)).toBe(200)
  })
  it('isTyping: text fields yes, range sliders and buttons no', () => {
    const area = document.createElement('textarea'); const range = document.createElement('input'); range.type = 'range'
    const text = document.createElement('input'); const button = document.createElement('button')
    expect(isTyping(area)).toBe(true); expect(isTyping(text)).toBe(true)
    expect(isTyping(range)).toBe(false); expect(isTyping(button)).toBe(false); expect(isTyping(null)).toBe(false)
  })
})

describe('versions from the lineage graph', () => {
  const src = rec('src', { source: 'import', createdAt: 1 })
  const v1 = rec('v1', { op: 'inpaint', createdAt: 10 })
  const v2 = rec('v2', { op: 'edit', createdAt: 20 })
  const mask = rec('mask', { source: 'derived', tags: ['mask'], createdAt: 5 })
  const grown = rec('grown', { source: 'derived', tags: ['outpaint'], createdAt: 6 })
  const nodes = [src, v1, v2, mask, grown, rec('other', { op: 'upscale', createdAt: 30 })]
  const edges = [edge('mask', 'src'), edge('v1', 'src'), edge('v1', 'mask', 'mask'), edge('v2', 'v1'), edge('grown', 'src'), edge('other', 'v2')]

  it('lists the source and the results of the mode oldest first, ignoring masks and other ops', () => {
    const list = computeVersions('edit', 'src', { nodes, edges })
    expect(list.root?.id).toBe('src')
    expect(list.versions.map((v) => v.id)).toEqual(['v1', 'v2'])
  })
  it('a continued source (v1) still shows the whole chain with the original as Source', () => {
    const list = computeVersions('edit', 'v1', { nodes, edges })
    expect(list.root?.id).toBe('src')
    expect(list.versions.map((v) => v.id)).toEqual(['v1', 'v2'])
  })
  it('an expanded canvas is passed through; a result of an expanded source belongs to the original', () => {
    const r = rec('r', { op: 'inpaint', createdAt: 40 })
    const list = computeVersions('edit', 'grown', { nodes: [...nodes, r], edges: [...edges, edge('r', 'grown')] })
    expect(list.root?.id).toBe('src')
    expect(list.versions.map((v) => v.id)).toContain('r')
  })
  it('other modes see their own results only', () => {
    expect(computeVersions('enhance', 'v2', { nodes, edges }).versions.map((v) => v.id)).toEqual(['other'])
  })
  it('no source → empty; no lineage yet → no versions', () => {
    expect(computeVersions('edit', undefined, undefined)).toEqual({ root: undefined, versions: [] })
    expect(computeVersions('edit', 'src', undefined).versions).toEqual([])
  })
  it('labels', () => {
    expect(versionLabel(0)).toBe('v1')
    expect(scaleLabel({ width: 1536 }, { width: 6144 })).toBe('4×')
    expect(scaleLabel({ width: 1000 }, { width: 2500 })).toBe('2.5×')
    expect(scaleLabel({ width: 1000 }, { width: 1050 })).toBeUndefined()
    expect(scaleLabel(undefined, { width: 100 })).toBeUndefined()
  })
})

describe('synchronised playback', () => {
  const video = (): VideoLike & { plays: number; pauses: number } => {
    const v = { currentTime: 0, paused: true, muted: false, duration: 6, plays: 0, pauses: 0, play() { v.plays++; v.paused = false; return Promise.resolve() }, pause() { v.pauses++; v.paused = true } }
    return v
  }
  it('play / pause / seek reach both; the source is always muted, the result follows the mute switch', () => {
    const g = new SyncGroup(); const a = video(); const b = video()
    g.attach('before', a); g.attach('after', b)
    expect(a.muted).toBe(true); expect(b.muted).toBe(false)
    g.play()
    expect(a.plays).toBe(1); expect(b.plays).toBe(1); expect(g.snapshot().playing).toBe(true)
    g.seek(2.5)
    expect(a.currentTime).toBe(2.5); expect(b.currentTime).toBe(2.5); expect(g.snapshot().time).toBe(2.5)
    g.setMuted(true)
    expect(b.muted).toBe(true); expect(a.muted).toBe(true)
    g.pause()
    expect(a.pauses).toBe(1); expect(b.pauses).toBe(1); expect(g.snapshot().playing).toBe(false)
  })
  it('the result is the master: it moves the clock and pulls a drifting follower back, a small drift is left alone', () => {
    const g = new SyncGroup(); const a = video(); const b = video()
    g.attach('before', a); g.attach('after', b)
    b.currentTime = 1; a.currentTime = 1 + DRIFT_SECONDS / 2
    g.tick('after', 1)
    expect(a.currentTime).toBeCloseTo(1 + DRIFT_SECONDS / 2); expect(g.snapshot().time).toBe(1)
    a.currentTime = 3
    g.tick('after', 1)
    expect(a.currentTime).toBe(1)
    // a follower's own tick does not move the clock, it resyncs to the master
    a.currentTime = 4; g.tick('before', 4)
    expect(a.currentTime).toBe(1); expect(g.snapshot().time).toBe(1)
    expect(needsResync(1, 1.5)).toBe(true); expect(needsResync(1, 1.05)).toBe(false)
  })
  it('an element that appears later (view mode switched) joins at the current time and play state', () => {
    const g = new SyncGroup(); const b = video()
    g.attach('after', b); g.play(); g.seek(3)
    const a = video(); g.attach('before', a)
    expect(a.currentTime).toBe(3); expect(a.plays).toBe(1)
    g.attach('before', null)
    g.tick('after', 3.2)
    expect(g.snapshot().time).toBe(3.2)
  })
  it('when the browser refuses unmuted playback it falls back to muted once, then gives up everywhere', async () => {
    const g = new SyncGroup(); const a = video(); const b = video()
    let first = true
    b.play = () => { b.plays++; if (!b.muted && first) { first = false; return Promise.reject(new Error('NotAllowedError')) } b.paused = false; return Promise.resolve() }
    g.attach('before', a); g.attach('after', b)
    g.play(); await Promise.resolve(); await Promise.resolve()
    expect(b.muted).toBe(true); expect(g.snapshot().muted).toBe(true); expect(g.snapshot().playing).toBe(true); expect(b.plays).toBe(2)
    const c = video(); c.play = () => Promise.reject(new Error('blocked'))
    const g2 = new SyncGroup(); const d = video(); g2.attach('before', d); g2.attach('after', c)
    g2.play(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    expect(g2.snapshot().playing).toBe(false); expect(d.pauses).toBeGreaterThan(0)
  })
  it('the scrubber covers the longest video; seeks clamp to it; playback end stops everyone', () => {
    const g = new SyncGroup(); const a = video(); const b = video(); b.duration = 8
    g.attach('before', a); g.attach('after', b)
    g.loaded('before', a); g.loaded('after', b)
    expect(g.snapshot().duration).toBe(8)
    g.seek(99); expect(g.snapshot().time).toBe(8)
    g.play(); g.ended(); expect(g.snapshot().playing).toBe(false)
  })
})

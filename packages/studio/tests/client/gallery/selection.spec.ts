import { describe, expect, it } from 'vitest'
import { clickSelect, emptySelection, extendTo, prune, rangeBetween, toggleGroup, toggleOne } from '../../../src/client/gallery/selection.js'
import { canSend, planSend } from '../../../src/client/gallery/send.js'

const ids = ['a', 'b', 'c', 'd', 'e', 'f']
describe('selection', () => {
  it('toggles one and remembers the anchor', () => {
    let s = toggleOne(emptySelection(), 'b')
    expect([...s.selected]).toEqual(['b']); expect(s.anchor).toBe('b')
    s = toggleOne(s, 'b'); expect(s.selected.size).toBe(0)
  })
  it('shift-click selects the range from the anchor, either direction, keeping earlier picks', () => {
    let s = clickSelect(emptySelection(), ids, 'b')
    s = clickSelect(s, ids, 'e', { shift: true })
    expect([...s.selected].sort()).toEqual(['b', 'c', 'd', 'e'])
    s = clickSelect(s, ids, 'a', { shift: true })
    expect([...s.selected].sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(rangeBetween(ids, 'e', 'c')).toEqual(['c', 'd', 'e'])
    expect(rangeBetween(ids, undefined, 'c')).toEqual(['c'])
    expect(extendTo(emptySelection(), ids, 'd').selected.has('d')).toBe(true)
  })
  it('ctrl/cmd-click toggles without touching the rest', () => {
    let s = clickSelect(emptySelection(), ids, 'a')
    s = clickSelect(s, ids, 'c', { meta: true })
    s = clickSelect(s, ids, 'a', { ctrl: true })
    expect([...s.selected]).toEqual(['c'])
  })
  it('selects a whole day, deselects it when all are in, and prunes vanished ids', () => {
    let s = toggleGroup(emptySelection(), ['a', 'b'])
    expect(s.selected.size).toBe(2)
    s = toggleGroup(s, ['a', 'b', 'c']); expect(s.selected.size).toBe(3)
    s = toggleGroup(s, ['a', 'b', 'c']); expect(s.selected.size).toBe(0)
    s = toggleGroup(emptySelection(), ['a', 'b'])
    expect([...prune(s, new Set(['b'])).selected]).toEqual(['b'])
    expect(prune(s, new Set(['a', 'b']))).toBe(s)
  })
})

describe('send plans', () => {
  const img = (id: string) => ({ id, kind: 'image' as const })
  const vid = (id: string) => ({ id, kind: 'video' as const })
  it('puts images and videos into the right roles', () => {
    expect(planSend('edit', [vid('v'), img('i')])).toEqual([{ mode: 'edit', role: 'source', assetIds: ['i'] }])
    expect(planSend('video', [img('a'), img('b'), img('c')])).toEqual([{ mode: 'video', role: 'startFrame', assetIds: ['a'] }, { mode: 'video', role: 'endFrame', assetIds: ['b'] }])
    expect(planSend('video', [vid('v')])).toEqual([{ mode: 'video', role: 'video', assetIds: ['v'] }])
    expect(planSend('enhance', [vid('v')])).toEqual([{ mode: 'enhance', role: 'video', assetIds: ['v'] }])
    expect(planSend('enhance', [img('a')])).toEqual([{ mode: 'enhance', role: 'source', assetIds: ['a'] }])
    expect(planSend('reference', [img('a'), img('b'), vid('v')])).toEqual([{ mode: 'image', role: 'reference', assetIds: ['a', 'b'] }])
    expect(planSend('restyle', [img('a')])).toEqual([])
    expect(canSend('edit', vid('v'))).toBe(false)
  })
})

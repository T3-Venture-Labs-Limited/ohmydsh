import { describe, expect, it } from 'vitest'
import { createTypeahead, firstEnabled, isTypeaheadKey, lastEnabled, stepIndex, typeaheadIndex } from '../../src/kit/menu-nav.ts'

const items = [{ text: 'Apple' }, { text: 'Avocado', disabled: true }, { text: 'Banana' }, { text: 'Blueberry' }, { text: 'Cherry', disabled: true }]

describe('menu-nav', () => {
  it('walks enabled rows and wraps', () => {
    expect(stepIndex(items, -1, 1)).toBe(0)
    expect(stepIndex(items, 0, 1)).toBe(2)
    expect(stepIndex(items, 3, 1)).toBe(0)
    expect(stepIndex(items, 0, -1)).toBe(3)
    expect(stepIndex(items, items.length, -1)).toBe(3)
    expect(stepIndex(items, 3, 1, false)).toBe(-1)
    expect(stepIndex([], 0, 1)).toBe(-1)
    expect(stepIndex([{ text: 'a', disabled: true }], -1, 1)).toBe(-1)
  })

  it('finds the first and last enabled rows', () => {
    expect(firstEnabled(items)).toBe(0)
    expect(lastEnabled(items)).toBe(3)
  })

  it('typeahead cycles repeated letters and matches longer prefixes', () => {
    expect(typeaheadIndex(items, 0, 'b')).toBe(2)
    expect(typeaheadIndex(items, 2, 'b')).toBe(3)
    expect(typeaheadIndex(items, 3, 'b')).toBe(2)
    expect(typeaheadIndex(items, 0, 'bl')).toBe(3)
    expect(typeaheadIndex(items, 0, 'a')).toBe(0)
    expect(typeaheadIndex(items, -1, 'c')).toBe(-1)
    expect(typeaheadIndex(items, 0, 'zzz')).toBe(-1)
    expect(typeaheadIndex(items, 0, '')).toBe(-1)
  })

  it('typeahead buffer accumulates and resets', async () => {
    const t = createTypeahead(10)
    expect(t.push('b')).toBe('b')
    expect(t.push('l')).toBe('bl')
    await new Promise((r) => setTimeout(r, 30))
    expect(t.push('a')).toBe('a')
    t.reset()
    expect(t.push('x')).toBe('x')
  })

  it('recognises typeahead keys', () => {
    expect(isTypeaheadKey({ key: 'a', ctrlKey: false, altKey: false, metaKey: false })).toBe(true)
    expect(isTypeaheadKey({ key: 'a', ctrlKey: true, altKey: false, metaKey: false })).toBe(false)
    expect(isTypeaheadKey({ key: 'Enter', ctrlKey: false, altKey: false, metaKey: false })).toBe(false)
    expect(isTypeaheadKey({ key: ' ', ctrlKey: false, altKey: false, metaKey: false })).toBe(false)
  })
})

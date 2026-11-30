import { describe, expect, it } from 'vitest'
import { buildRows, displayOrder, filterOptions, matchScore, scrollIntoRange, visibleRange } from '../../src/kit/combobox-core.ts'
import type { ComboboxOption } from '../../src/kit/combobox-core.ts'

const opts: ComboboxOption[] = [
  { value: 'nb', label: 'Nano Banana 2.1', group: 'Google', keywords: 'gemini' },
  { value: 'np', label: 'Nano Banana Pro', group: 'Google' },
  { value: 'gi', label: 'Grok Imagine', group: 'Subscriptions' },
  { value: 'gp', label: 'GPT Image 2.6', group: 'OpenRouter' },
  { value: 'fx', label: 'FLUX 3 Image', group: 'OpenRouter', disabled: true },
]

describe('combobox-core', () => {
  it('scores prefix < word start < substring < subsequence < none', () => {
    expect(matchScore('Nano Banana', 'nano')).toBe(0)
    expect(matchScore('Nano Banana', 'ban')).toBe(1)
    expect(matchScore('Nano Banana', 'nan')).toBe(0)
    expect(matchScore('Nano Banana', 'ana')).toBe(2)
    expect(matchScore('Nano Banana', 'nbn')).toBe(3)
    expect(matchScore('Nano Banana', 'xyz')).toBe(Number.POSITIVE_INFINITY)
    expect(matchScore('anything', '')).toBe(0)
  })

  it('filters across label and keywords, keeping group order and ranking inside groups', () => {
    expect(filterOptions(opts, '').map((o) => o.value)).toEqual(['nb', 'np', 'gi', 'gp', 'fx'])
    expect(filterOptions(opts, 'gem').map((o) => o.value)).toEqual(['nb'])
    expect(filterOptions(opts, 'pro').map((o) => o.value)).toEqual(['np'])
    expect(filterOptions(opts, 'image').map((o) => o.value)).toEqual(['gi', 'gp', 'fx'])
    expect(filterOptions(opts, 'zzzz')).toEqual([])
  })

  it('lays out group headings and options with offsets', () => {
    const layout = buildRows(opts, () => 40, 24)
    expect(layout.rows.map((r) => r.kind)).toEqual(['group', 'option', 'option', 'group', 'option', 'group', 'option', 'option'])
    expect(layout.total).toBe(3 * 24 + 5 * 40)
    expect(layout.rows[1]).toMatchObject({ top: 24, height: 40, index: 0 })
    expect(displayOrder(layout).map((o) => o.value)).toEqual(['nb', 'np', 'gi', 'gp', 'fx'])
  })

  it('options without a group have no heading', () => {
    expect(buildRows([{ value: 'a', label: 'A' }], () => 10, 5).rows.map((r) => r.kind)).toEqual(['option'])
  })

  it('computes the visible window', () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({ top: i * 10, height: 10 }))
    expect(visibleRange(rows, 0, 100, 0)).toEqual([0, 10])
    expect(visibleRange(rows, 500, 100, 20)).toEqual([48, 62])
    expect(visibleRange(rows, 5000, 100, 0)).toEqual([100, 100])
  })

  it('scrolls the minimum distance into range', () => {
    expect(scrollIntoRange(100, 200, 150, 40)).toBe(100)
    expect(scrollIntoRange(100, 200, 50, 40)).toBe(50)
    expect(scrollIntoRange(100, 200, 280, 40)).toBe(120)
  })
})

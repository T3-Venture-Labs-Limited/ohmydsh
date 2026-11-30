// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { Combobox } from '../../src/kit/Combobox.tsx'
import type { ComboboxOption } from '../../src/kit/Combobox.tsx'
import { cleanup, click, focus, h, key, mount, q, qa, type } from './helpers.ts'

afterEach(cleanup)

const small: ComboboxOption[] = [
  { value: 'nb', label: 'Nano Banana 2.1', group: 'Google' },
  { value: 'np', label: 'Nano Banana Pro', group: 'Google' },
  { value: 'gi', label: 'Grok Imagine', group: 'Subscriptions', disabled: true },
  { value: 'gp', label: 'GPT Image 2.6', group: 'OpenRouter' },
]
const long: ComboboxOption[] = Array.from({ length: 120 }, (_, i) => ({ value: `m${i}`, label: `Model ${i}`, group: i < 60 ? 'Alpha' : 'Beta' }))

function setup(options: ComboboxOption[], extra: Record<string, unknown> = {}) {
  const onChange = vi.fn()
  function Harness() {
    const [value, setValue] = useState<string | undefined>('nb')
    return h(Combobox, { options, value, label: 'Models', onChange: (v: string, o: ComboboxOption) => { setValue(v); onChange(v, o) }, ...extra }, h('button', { id: 'trigger' }, 'Model'))
  }
  mount(h(Harness))
  return { onChange, trigger: q('#trigger') }
}
const input = () => q<HTMLInputElement>('input[role="combobox"]')
const active = () => document.getElementById(input().getAttribute('aria-activedescendant') ?? '')
const opts = () => qa('[role="option"]')

describe('Combobox', () => {
  it('opens a dialog with a focused search field and an ARIA combobox/listbox pair', () => {
    const { trigger } = setup(small)
    click(trigger)
    expect(document.activeElement).toBe(input())
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    expect(input().getAttribute('aria-controls')).toBe(q('[role="listbox"]').id)
    expect(input().getAttribute('aria-autocomplete')).toBe('list')
    expect(opts().map((o) => o.textContent)).toEqual(['Nano Banana 2.1', 'Nano Banana Pro', 'Grok Imagine', 'GPT Image 2.6'])
    expect(opts()[0]?.getAttribute('aria-selected')).toBe('true')
    expect(opts()[2]?.getAttribute('aria-disabled')).toBe('true')
    expect(qa('.dk-combo__group').map((g) => g.textContent)).toEqual(['Google', 'Subscriptions', 'OpenRouter'])
  })

  it('starts the highlight on the selected option and moves it with arrows via aria-activedescendant, skipping disabled', () => {
    const { trigger } = setup(small)
    click(trigger)
    expect(active()?.textContent).toBe('Nano Banana 2.1')
    key(input(), 'ArrowDown')
    expect(active()?.textContent).toBe('Nano Banana Pro')
    key(input(), 'ArrowDown')
    expect(active()?.textContent).toBe('GPT Image 2.6')
    key(input(), 'ArrowDown')
    expect(active()?.textContent).toBe('Nano Banana 2.1') // wraps
    key(input(), 'ArrowUp')
    expect(active()?.textContent).toBe('GPT Image 2.6')
    expect(document.activeElement).toBe(input()) // DOM focus never leaves the field
  })

  it('Enter selects the highlighted option, closes, and returns focus to the trigger', () => {
    const { trigger, onChange } = setup(small)
    focus(trigger)
    click(trigger, { detail: 0 })
    key(input(), 'ArrowDown')
    key(input(), 'Enter')
    expect(onChange).toHaveBeenCalledWith('np', expect.objectContaining({ value: 'np' }))
    expect(document.querySelector('[role="listbox"]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('does not select on Enter during IME composition', () => {
    const { trigger, onChange } = setup(small)
    click(trigger)
    key(input(), 'Enter', { isComposing: true })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('click selects; disabled options do nothing', () => {
    const { trigger, onChange } = setup(small)
    click(trigger)
    click(opts()[2] as HTMLElement)
    expect(onChange).not.toHaveBeenCalled()
    click(opts()[3] as HTMLElement)
    expect(onChange).toHaveBeenCalledWith('gp', expect.anything())
  })

  it('filters as you type, highlights the best match, announces the count, and shows an empty state', () => {
    const { trigger } = setup(small)
    click(trigger)
    type(input(), 'pro')
    expect(opts().map((o) => o.textContent)).toEqual(['Nano Banana Pro'])
    expect(active()?.textContent).toBe('Nano Banana Pro')
    expect(q('[role="status"]').textContent).toBe('1 result')
    type(input(), 'zzz')
    expect(opts()).toHaveLength(0)
    expect(q('.dk-combo__empty').textContent).toBe('No matches')
    expect(input().hasAttribute('aria-activedescendant')).toBe(false)
  })

  it('Escape closes it', () => {
    const { trigger } = setup(small)
    focus(trigger)
    click(trigger)
    key(input(), 'Escape')
    expect(document.querySelector('[role="listbox"]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('virtualises a 120-row catalogue and still reaches every option by keyboard', () => {
    const { trigger, onChange } = setup(long, { value: undefined })
    click(trigger)
    const rendered = opts().length
    expect(rendered).toBeGreaterThan(0)
    expect(rendered).toBeLessThan(40)
    expect(q('.dk-combo__rows').style.height).toBe(`${120 * 36 + 2 * 28}px`)
    expect(opts()[0]?.getAttribute('aria-setsize')).toBe('120')
    key(input(), 'ArrowUp') // wraps to the last option
    expect(active()?.textContent).toBe('Model 119')
    expect(q('[role="listbox"]').scrollTop).toBeGreaterThan(0)
    key(input(), 'Enter')
    expect(onChange).toHaveBeenCalledWith('m119', expect.anything())
  })

  it('virtual rows are absolutely positioned at their computed offsets', () => {
    const { trigger } = setup(long)
    click(trigger)
    const first = opts()[0] as HTMLElement
    expect(first.style.position).toBe('absolute')
    expect(first.style.top).toBe('28px') // under the first group heading
    expect(first.style.height).toBe('36px')
  })

  it('renders custom rows and honours optionHeight', () => {
    const { trigger } = setup(small, { renderOption: (o: ComboboxOption) => h('b', { className: 'custom' }, `#${o.label}`), optionHeight: () => 60 })
    click(trigger)
    expect(opts()[0]?.querySelector('.custom')?.textContent).toBe('#Nano Banana 2.1')
    expect((opts()[0] as HTMLElement).style.minHeight).toBe('60px')
  })
})

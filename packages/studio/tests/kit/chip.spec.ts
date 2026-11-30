// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { Chip, ChipSelect } from '../../src/kit/Chip.tsx'
import { cleanup, click, h, key, mount, q, qa, type } from './helpers.ts'

afterEach(cleanup)

describe('Chip', () => {
  it('renders a 28px-class button with icon slot, label and optional chevron', () => {
    mount(h(Chip, { icon: h('i', { className: 'ico' }), chevron: true, selected: true, id: 'c' }, '3:2'))
    const chip = q('#c')
    expect(chip.tagName).toBe('BUTTON')
    expect(chip.getAttribute('type')).toBe('button')
    expect(chip.classList.contains('dk-chip')).toBe(true)
    expect(chip.classList.contains('dk-chip--chevron')).toBe(true)
    expect(chip.hasAttribute('data-selected')).toBe(true)
    expect(chip.querySelector('.dk-chip__icon .ico')).not.toBeNull()
    expect(chip.querySelector('.dk-chip__label')?.textContent).toBe('3:2')
    expect(chip.querySelector('.dk-chip__chevron')).not.toBeNull()
  })

  it('a toggle that is on is `is-selected`; a chip that only shows a value is `is-valued` (look themes recolour "selected")', () => {
    mount(h(Chip, { 'aria-pressed': true, selected: true, id: 't' }, 'Audio'))
    expect(q('#t').classList.contains('is-selected')).toBe(true)
    expect(q('#t').classList.contains('is-valued')).toBe(false)
    cleanup()
    mount(h(Chip, { selected: true, chevron: true, id: 'v' }, '3:2'))
    expect(q('#v').classList.contains('is-valued')).toBe(true)
    expect(q('#v').classList.contains('is-selected')).toBe(false)
    expect(q('#v').hasAttribute('data-selected')).toBe(true)
  })

  it('supports toggle chips and disabled', () => {
    const onClick = vi.fn()
    mount(h(Chip, { 'aria-pressed': true, onClick, id: 'c' }, 'Audio'), )
    click(q('#c'))
    expect(onClick).toHaveBeenCalledTimes(1)
    cleanup()
    mount(h(Chip, { disabled: true, onClick, id: 'd' }, 'Off'))
    expect((q('#d') as HTMLButtonElement).disabled).toBe(true)
  })
})

const ratios = [
  { value: '1:1', label: '1:1' },
  { value: '3:2', label: '3:2', description: 'Landscape' },
  { value: '16:9', label: '16:9', disabled: true },
]

describe('ChipSelect', () => {
  function Harness(props: { searchable?: boolean }) {
    const [value, setValue] = useState<string | undefined>('3:2')
    return h(ChipSelect<string>, { value, onChange: setValue, options: ratios, label: 'Aspect ratio', searchable: props.searchable ?? false })
  }

  it('names the chip with its label and value and opens a radio menu', () => {
    mount(h(Harness))
    const chip = q('button.dk-chip')
    expect(chip.getAttribute('aria-label')).toBe('Aspect ratio: 3:2')
    expect(chip.textContent).toBe('3:2')
    click(chip)
    expect(q('[role="menu"]').getAttribute('aria-label')).toBe('Aspect ratio')
    const radios = qa('[role="menuitemradio"]')
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
    expect((radios[2] as HTMLButtonElement).disabled).toBe(true)
  })

  it('choosing an option updates the chip and closes', () => {
    mount(h(Harness))
    click(q('button.dk-chip'))
    click(qa('[role="menuitemradio"]')[0] as HTMLElement)
    expect(q('button.dk-chip').textContent).toBe('1:1')
    expect(document.querySelector('[role="menu"]')).toBeNull()
  })

  it('opens upward by default and is keyboard operable', () => {
    mount(h(Harness))
    const chip = q('button.dk-chip')
    key(chip, 'ArrowDown')
    expect(document.activeElement?.textContent).toContain('3:2')
    key(document.activeElement, 'ArrowUp')
    expect(document.activeElement?.textContent).toBe('1:1')
    key(document.activeElement, 'Escape')
    expect(document.activeElement).toBe(chip)
  })

  it('searchable mode opens a combobox', () => {
    mount(h(Harness, { searchable: true }))
    click(q('button.dk-chip'))
    expect(document.activeElement?.getAttribute('role')).toBe('combobox')
    type(document.activeElement as HTMLInputElement, '16')
    expect(qa('[role="option"]').map((o) => o.textContent)).toEqual(['16:9'])
  })

  it('shows the placeholder when nothing is selected', () => {
    mount(h(ChipSelect<string>, { value: undefined, onChange: () => {}, options: ratios, label: 'Style', placeholder: 'Style' }))
    expect(q('button.dk-chip').getAttribute('aria-label')).toBe('Style: Style')
    expect(q('button.dk-chip').hasAttribute('data-selected')).toBe(false)
  })
})

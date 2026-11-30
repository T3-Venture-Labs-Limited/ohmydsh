// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { useState } from 'react'
import { SegmentedControl } from '../../src/kit/SegmentedControl.tsx'
import { cleanup, click, h, key, mount, q, qa } from './helpers.ts'

afterEach(cleanup)

function Harness() {
  const [value, setValue] = useState<'all' | 'ws' | 'session'>('all')
  return h(SegmentedControl<'all' | 'ws' | 'session'>, {
    id: 'scope', label: 'Scope', value, onChange: setValue,
    options: [
      { value: 'all', label: 'All sessions', count: 148, icon: h('i', { className: 'ico' }) },
      { value: 'ws', label: 'This workspace', count: 52 },
      { value: 'session', label: 'This session', disabled: true },
    ],
  })
}

describe('SegmentedControl icon and count', () => {
  it('renders the icon, label and count inside each tab', () => {
    mount(h(Harness))
    const tabs = qa('[role="tab"]')
    expect(tabs[0]?.querySelector('.dk-segmented__icon .ico')).not.toBeNull()
    expect(tabs[0]?.querySelector('.dk-segmented__label')?.textContent).toBe('All sessions')
    expect(tabs[0]?.querySelector('.dk-segmented__count')?.textContent).toBe('148')
    expect(tabs[1]?.querySelector('.dk-segmented__icon')).toBeNull()
    expect(tabs[2]?.querySelector('.dk-segmented__count')).toBeNull()
    expect(tabs[0]?.textContent).toBe('All sessions148')
  })

  it('does not point aria-controls at panels that do not exist', () => {
    mount(h(Harness))
    for (const tab of qa('[role="tab"]')) expect(tab.hasAttribute('aria-controls')).toBe(false)
  })

  it('keeps tablist keyboard behaviour, skipping disabled tabs', () => {
    mount(h(Harness))
    const first = q('#scope-all')
    first.focus()
    key(first, 'ArrowRight')
    expect(q('#scope-ws').getAttribute('aria-selected')).toBe('true')
    key(q('#scope-ws'), 'ArrowRight')
    expect(q('#scope-all').getAttribute('aria-selected')).toBe('true')
    click(q('#scope-ws'))
    expect(q('#scope-ws').getAttribute('aria-selected')).toBe('true')
  })
})

describe('SegmentedControl content sizing', () => {
  function Content({ sizing }: { sizing?: 'equal' | 'content' }) {
    const [value, setValue] = useState<'a' | 'b'>('a')
    return h(SegmentedControl<'a' | 'b'>, {
      id: 'c', label: 'Content', value, onChange: setValue, ...(sizing === undefined ? {} : { sizing }),
      options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'A much longer label', count: 12 }],
    })
  }

  it('is equal-width by default and keeps the calc-driven indicator', () => {
    mount(h(Content, {}))
    const root = q('[role="tablist"]')
    expect(root.classList.contains('dk-segmented--content')).toBe(false)
    expect(root.style.getPropertyValue('--dk-indicator-x')).toBe('')
  })

  it('measures the selected tab for the indicator in content mode and follows the selection', () => {
    const box = (el: HTMLElement) => (el.id === 'c-b' ? { left: 60, width: 140 } : { left: 4, width: 56 })
    const origLeft = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')
    const origWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', { configurable: true, get() { return box(this as HTMLElement).left } })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return box(this as HTMLElement).width } })
    try {
      mount(h(Content, { sizing: 'content' }))
      const root = q('[role="tablist"]')
      expect(root.classList.contains('dk-segmented--content')).toBe(true)
      expect(root.style.getPropertyValue('--dk-indicator-x')).toBe('4px')
      expect(root.style.getPropertyValue('--dk-indicator-w')).toBe('56px')
      click(q('#c-b'))
      expect(root.style.getPropertyValue('--dk-indicator-x')).toBe('60px')
      expect(root.style.getPropertyValue('--dk-indicator-w')).toBe('140px')
    } finally {
      if (origLeft !== undefined) Object.defineProperty(HTMLElement.prototype, 'offsetLeft', origLeft)
      if (origWidth !== undefined) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', origWidth)
    }
  })
})

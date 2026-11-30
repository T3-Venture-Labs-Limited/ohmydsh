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

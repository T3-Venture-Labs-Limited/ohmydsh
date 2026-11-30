// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Menu } from '../../src/kit/Menu.tsx'
import type { MenuEntry } from '../../src/kit/Menu.tsx'
import { cleanup, click, focus, h, key, mount, q, qa } from './helpers.ts'

afterEach(cleanup)

const entries: MenuEntry[] = [
  { type: 'label', id: 'l1', text: 'Actions' },
  { id: 'copy', label: 'Copy prompt', shortcut: 'C' },
  { id: 'delete', label: 'Delete', danger: true },
  { type: 'separator', id: 's1' },
  { id: 'gone', label: 'Archive', disabled: true },
  { type: 'section', id: 'sec', label: 'View', items: [
    { id: 'grid', label: 'Grid', kind: 'radio', checked: true },
    { id: 'list', label: 'List', kind: 'radio', checked: false },
    { id: 'meta', label: 'Show details', kind: 'checkbox', checked: true },
  ] },
]

function setup(extra: Partial<Parameters<typeof Menu>[0]> = {}) {
  const onSelect = vi.fn()
  mount(h(Menu, { items: entries, onSelect, label: 'Actions menu', ...extra }, h('button', { id: 'trigger' }, 'More')))
  return { onSelect, trigger: q('#trigger') }
}

const rows = () => qa('[role^="menuitem"]')
const names = () => rows().map((r) => r.textContent)

describe('Menu', () => {
  it('opens on click into a role=menu card with menuitem rows, a group and a separator', () => {
    const { trigger } = setup()
    expect(document.querySelector('[role="menu"]')).toBeNull()
    click(trigger)
    const menu = q('[role="menu"]')
    expect(menu.getAttribute('aria-label')).toBe('Actions menu')
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(names()).toEqual(['Copy promptC', 'Delete', 'Archive', 'Grid', 'List', 'Show details'])
    expect(rows().map((r) => r.getAttribute('role'))).toEqual(['menuitem', 'menuitem', 'menuitem', 'menuitemradio', 'menuitemradio', 'menuitemcheckbox'])
    expect(rows().map((r) => r.getAttribute('aria-checked'))).toEqual([null, null, null, 'true', 'false', 'true'])
    const group = q('[role="group"]')
    expect(q(`#${group.getAttribute('aria-labelledby')}`).textContent).toBe('View')
    expect(qa('[role="separator"]')).toHaveLength(1)
  })

  it('a pointer open leaves focus on the list; the first arrow enters at the first/last enabled row', () => {
    const { trigger } = setup()
    click(trigger)
    expect(document.activeElement).toBe(q('.dk-menu'))
    key(document.activeElement, 'ArrowDown')
    expect(document.activeElement?.textContent).toBe('Copy promptC')
  })

  it('a keyboard open (Enter) and ArrowDown focus the first row; ArrowUp focuses the last', () => {
    const { trigger } = setup()
    click(trigger, { detail: 0 })
    expect(document.activeElement?.textContent).toBe('Grid') // the checked radio is where focus starts
    key(document.activeElement, 'Escape')
    key(trigger, 'ArrowUp')
    expect(document.activeElement?.textContent).toBe('Show details')
  })

  it('walks with arrows (skipping disabled, wrapping), Home and End', () => {
    const { trigger } = setup()
    click(trigger)
    key(document.activeElement, 'ArrowDown')
    key(document.activeElement, 'ArrowDown')
    expect(document.activeElement?.textContent).toBe('Delete')
    key(document.activeElement, 'ArrowDown')
    expect(document.activeElement?.textContent).toBe('Grid') // Archive is disabled
    key(document.activeElement, 'End')
    expect(document.activeElement?.textContent).toBe('Show details')
    key(document.activeElement, 'ArrowDown')
    expect(document.activeElement?.textContent).toBe('Copy promptC')
    key(document.activeElement, 'ArrowUp')
    expect(document.activeElement?.textContent).toBe('Show details')
    key(document.activeElement, 'Home')
    expect(document.activeElement?.textContent).toBe('Copy promptC')
  })

  it('keeps exactly one roving tab stop', () => {
    const { trigger } = setup()
    click(trigger)
    key(document.activeElement, 'ArrowDown')
    key(document.activeElement, 'ArrowDown')
    expect(rows().filter((r) => r.tabIndex === 0).map((r) => r.textContent)).toEqual(['Delete'])
  })

  it('typeahead jumps to a row by its label', () => {
    const { trigger } = setup()
    click(trigger)
    vi.useFakeTimers()
    try {
      key(document.activeElement, 'd')
      expect(document.activeElement?.textContent).toBe('Delete')
      key(document.activeElement, 'e')
      expect(document.activeElement?.textContent).toBe('Delete') // buffer "de" still matches
      vi.advanceTimersByTime(700)
      key(document.activeElement, 'l')
      expect(document.activeElement?.textContent).toBe('List')
    } finally {
      vi.useRealTimers()
    }
  })

  it('selecting a row calls onSelect and closes, returning focus to the trigger', () => {
    const { trigger, onSelect } = setup()
    focus(trigger)
    click(trigger)
    click(q('[role="menuitem"]'))
    expect(onSelect).toHaveBeenCalledWith('copy', expect.objectContaining({ id: 'copy' }))
    expect(document.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('checkbox rows stay open when activated', () => {
    const { trigger, onSelect } = setup()
    click(trigger)
    click(rows()[5] as HTMLElement)
    expect(onSelect).toHaveBeenCalledWith('meta', expect.anything())
    expect(document.querySelector('[role="menu"]')).not.toBeNull()
  })

  it('does not activate disabled rows', () => {
    const { trigger, onSelect } = setup()
    click(trigger)
    click(rows()[2] as HTMLElement)
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('Escape and Tab close it and return focus to the trigger', () => {
    const { trigger } = setup()
    focus(trigger)
    click(trigger)
    key(document.activeElement, 'ArrowDown')
    key(document.activeElement, 'Escape')
    expect(document.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    click(trigger)
    const tab = key(document.activeElement, 'Tab')
    expect(tab.defaultPrevented).toBe(true)
    expect(document.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('works controlled and with an anchor instead of a trigger child', () => {
    const onOpenChange = vi.fn()
    const anchor = document.createElement('div')
    document.body.append(anchor)
    mount(h(Menu, { items: entries, onSelect: vi.fn(), label: 'Ctx', open: true, onOpenChange, anchor }))
    expect(q('[role="menu"]').getAttribute('aria-label')).toBe('Ctx')
    key(document.activeElement, 'Escape')
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(q('[role="menu"]')).toBeTruthy() // still controlled open
  })
})

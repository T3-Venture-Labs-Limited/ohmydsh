// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { Popover } from '../../src/kit/Popover.tsx'
import { act } from 'react'
import { cleanup, click, focus, fire, h, key, mount, q } from './helpers.ts'

afterEach(cleanup)

function Harness(props: { onChange?: (open: boolean, reason: string) => void; trap?: boolean; role?: 'dialog' | 'menu'; outside?: boolean }) {
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return h('div', null,
    h('button', { id: 'trigger', ref: setAnchor, onClick: () => setOpen((o) => !o) }, 'Open'),
    h('button', { id: 'other' }, 'Other'),
    h(Popover, {
      open, anchor, label: 'Settings', role: props.role ?? 'dialog', trapFocus: props.trap ?? false,
      onOpenChange: (next: boolean, reason) => { props.onChange?.(next, reason); setOpen(next) },
    }, h('input', { id: 'a', 'aria-label': 'A' }), h('button', { id: 'b' }, 'B')),
  )
}

describe('Popover', () => {
  it('renders into document.body with a role, label and anchor aria wiring', () => {
    const view = mount(h(Harness))
    const trigger = q('#trigger')
    expect(document.querySelector('.dk-popover')).toBeNull()
    click(trigger)
    const pop = q('.dk-popover')
    expect(pop.parentElement).toBe(document.body)
    expect(view.container.contains(pop)).toBe(false)
    expect(pop.getAttribute('role')).toBe('dialog')
    expect(pop.getAttribute('aria-label')).toBe('Settings')
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(trigger.getAttribute('aria-controls')).toBe(pop.id)
    click(trigger)
    expect(document.querySelector('.dk-popover')).toBeNull()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(trigger.hasAttribute('aria-controls')).toBe(false)
  })

  it('mirrors the menu role onto aria-haspopup', () => {
    mount(h(Harness, { role: 'menu' }))
    click(q('#trigger'))
    expect(q('#trigger').getAttribute('aria-haspopup')).toBe('menu')
  })

  it('moves focus to the first focusable on open and back to the trigger on Escape', () => {
    const changes: string[] = []
    mount(h(Harness, { onChange: (open, reason) => changes.push(`${open}:${reason}`) }))
    focus(q('#trigger'))
    click(q('#trigger'))
    expect(document.activeElement).toBe(q('#a'))
    key(document.activeElement, 'Escape')
    expect(changes).toEqual(['false:escape'])
    expect(document.querySelector('.dk-popover')).toBeNull()
    expect(document.activeElement).toBe(q('#trigger'))
  })

  it('closes on an outside press but not on a press inside or on the anchor', () => {
    const changes: string[] = []
    mount(h(Harness, { onChange: (open, reason) => changes.push(`${open}:${reason}`) }))
    click(q('#trigger'))
    fire(q('#b'), new MouseEvent('pointerdown', { bubbles: true }))
    expect(changes).toEqual([])
    fire(q('#trigger'), new MouseEvent('pointerdown', { bubbles: true }))
    expect(changes).toEqual([])
    fire(q('#other'), new MouseEvent('pointerdown', { bubbles: true }))
    expect(changes).toEqual(['false:outside'])
  })

  it('does not steal focus back when the user pressed another focusable', () => {
    mount(h(Harness))
    click(q('#trigger'))
    focus(q('#other'))
    fire(q('#other'), new MouseEvent('pointerdown', { bubbles: true }))
    expect(document.activeElement).toBe(q('#other'))
  })

  it('closes when focus moves outside (non-trapping popover)', () => {
    const changes: string[] = []
    mount(h(Harness, { onChange: (open, reason) => changes.push(`${open}:${reason}`) }))
    click(q('#trigger'))
    focus(q('#a'))
    focus(q('#other'))
    expect(changes).toEqual(['false:focus-out'])
  })

  it('traps Tab inside when trapFocus is set', () => {
    mount(h(Harness, { trap: true }))
    click(q('#trigger'))
    expect(document.activeElement).toBe(q('#a'))
    focus(q('#b'))
    const forward = key(document.activeElement, 'Tab')
    expect(forward.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(q('#a'))
    const back = key(document.activeElement, 'Tab', { shiftKey: true })
    expect(back.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(q('#b'))
  })

  it('does not close on Escape during IME composition', () => {
    const onChange = vi.fn()
    mount(h(Harness, { onChange }))
    click(q('#trigger'))
    key(document.activeElement, 'Escape', { isComposing: true })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('stops keydown and click from reaching React ancestors of the portal host', () => {
    const outer = vi.fn()
    mount(h('div', { onKeyDown: outer, onClick: outer }, h(Harness)))
    click(q('#trigger'))
    outer.mockClear()
    key(q('#a'), 'Enter')
    click(q('#b'))
    expect(outer).not.toHaveBeenCalled()
  })

  it('only the topmost of nested popovers handles Escape and pressing in it is not outside', () => {
    const log: string[] = []
    function Nested() {
      const [outerOpen, setOuter] = useState(true)
      const [innerOpen, setInner] = useState(true)
      const [outerAnchor, setOuterAnchor] = useState<HTMLElement | null>(null)
      const [innerAnchor, setInnerAnchor] = useState<HTMLElement | null>(null)
      return h('div', null,
        h('button', { id: 't1', ref: setOuterAnchor }, 'one'),
        h(Popover, { open: outerOpen, anchor: outerAnchor, label: 'outer', closeOnFocusOut: false, onOpenChange: (o: boolean, r) => { log.push(`outer:${r}`); setOuter(o) } },
          h('button', { id: 't2', ref: setInnerAnchor }, 'two'),
          h(Popover, { open: innerOpen, anchor: innerAnchor, label: 'inner', closeOnFocusOut: false, onOpenChange: (o: boolean, r) => { log.push(`inner:${r}`); setInner(o) } },
            h('button', { id: 'deep' }, 'deep'))))
    }
    mount(h(Nested))
    fire(q('#deep'), new MouseEvent('pointerdown', { bubbles: true }))
    expect(log).toEqual([])
    key(q('#deep'), 'Escape')
    expect(log).toEqual(['inner:escape'])
    key(document.body, 'Escape')
    expect(log).toEqual(['inner:escape', 'outer:escape'])
  })

  it('keeps the card mounted for its exit animation when motion is allowed, then drops it', async () => {
    vi.useFakeTimers()
    const original = window.matchMedia
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    try {
      mount(h(Harness))
      click(q('#trigger'))
      expect(q('.dk-popover').getAttribute('data-state')).toBe('open')
      click(q('#trigger'))
      expect(q('.dk-popover').getAttribute('data-state')).toBe('closed')
      await act(async () => { await vi.advanceTimersByTimeAsync(200) })
      expect(document.querySelector('.dk-popover')).toBeNull()
    } finally {
      window.matchMedia = original
      vi.useRealTimers()
    }
  })

  it('positions with fixed coordinates and becomes visible', () => {
    mount(h(Harness))
    click(q('#trigger'))
    const pop = q('.dk-popover')
    expect(pop.style.visibility).toBe('visible')
    expect(pop.style.left).toMatch(/px$/)
    expect(['top', 'bottom', 'left', 'right']).toContain(pop.dataset.side)
  })
  it('re-places when the anchor moves without resizing (no scroll, no resize event)', async () => {
    mount(h(Harness))
    const trigger = q('#trigger')
    let left = 100
    trigger.getBoundingClientRect = () => ({ left, right: left + 60, top: 400, bottom: 428, width: 60, height: 28, x: left, y: 400, toJSON: () => ({}) }) as DOMRect
    click(trigger)
    const pop = q('.dk-popover')
    const nextFrame = async (): Promise<void> => { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 40)) }) }
    await nextFrame()
    const before = pop.style.left
    expect(before).toBe('100px')
    left = 260
    await nextFrame()
    expect(pop.style.left).toBe('260px')
    // Stops following once closed: moving the anchor afterwards does not touch the (removed) card.
    click(trigger)
    left = 10
    await nextFrame()
    expect(document.querySelector('.dk-popover')).toBeNull()
  })
})

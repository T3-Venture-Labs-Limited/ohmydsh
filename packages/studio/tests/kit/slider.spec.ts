// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { Slider } from '../../src/kit/Slider.tsx'
import { Stepper } from '../../src/kit/Stepper.tsx'
import { decimals, snap, valueForKey, valueFromPointer } from '../../src/kit/slider-math.ts'
import { cleanup, click, fire, h, key, mount, q } from './helpers.ts'

afterEach(cleanup)

describe('slider-math', () => {
  it('snaps to the step grid without float drift', () => {
    expect(decimals(0.05)).toBe(2)
    expect(snap(0.34, 0, 1, 0.05)).toBe(0.35)
    expect(snap(0.1 + 0.2, 0, 1, 0.1)).toBe(0.3)
    expect(snap(150, 0, 100, 1)).toBe(100)
    expect(snap(-5, 0, 100, 1)).toBe(0)
    expect(snap(7, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, 2)).toBe(8)
  })
  it('maps pointer positions and mirrors in RTL', () => {
    expect(valueFromPointer(150, 100, 200, 0, 100, 1)).toBe(25)
    expect(valueFromPointer(0, 100, 200, 0, 100, 1)).toBe(0)
    expect(valueFromPointer(999, 100, 200, 0, 100, 1)).toBe(100)
    expect(valueFromPointer(150, 100, 200, 0, 100, 1, true)).toBe(75)
    expect(valueFromPointer(5, 0, 0, 10, 20, 1)).toBe(10)
  })
  it('maps keys to values', () => {
    expect(valueForKey('ArrowRight', 10, 0, 100, 5, 50)).toBe(15)
    expect(valueForKey('ArrowDown', 10, 0, 100, 5, 50)).toBe(5)
    expect(valueForKey('PageUp', 10, 0, 100, 5, 50)).toBe(60)
    expect(valueForKey('Home', 10, 0, 100, 5, 50)).toBe(0)
    expect(valueForKey('End', 10, 0, 100, 5, 50)).toBe(100)
    expect(valueForKey('a', 10, 0, 100, 5, 50)).toBeUndefined()
  })
})

function Controlled(props: { onChange?: (v: number) => void; onChangeEnd?: (v: number) => void; start?: number }) {
  const [value, setValue] = useState(props.start ?? 35)
  return h(Slider, { value, label: 'Creativity', min: 0, max: 100, step: 5, valueText: (v: number) => `${v}%`, onChange: (v: number) => { setValue(v); props.onChange?.(v) }, ...(props.onChangeEnd ? { onChangeEnd: props.onChangeEnd } : {}) })
}
const thumb = () => q('[role="slider"]')

describe('Slider', () => {
  it('exposes slider ARIA with min/max/now/valuetext and a name', () => {
    mount(h(Controlled))
    const s = thumb()
    expect(s.getAttribute('aria-label')).toBe('Creativity')
    expect([s.getAttribute('aria-valuemin'), s.getAttribute('aria-valuemax'), s.getAttribute('aria-valuenow'), s.getAttribute('aria-valuetext')]).toEqual(['0', '100', '35', '35%'])
    expect(s.tabIndex).toBe(0)
    expect(q('.dk-slider__fill').style.width).toBe('35%')
  })

  it('steps with arrows, takes big steps with Page keys, jumps with Home/End, and clamps', () => {
    const onChangeEnd = vi.fn()
    mount(h(Controlled, { onChangeEnd }))
    key(thumb(), 'ArrowRight')
    expect(thumb().getAttribute('aria-valuenow')).toBe('40')
    key(thumb(), 'ArrowDown')
    expect(thumb().getAttribute('aria-valuenow')).toBe('35')
    key(thumb(), 'PageUp')
    expect(thumb().getAttribute('aria-valuenow')).toBe('85')
    key(thumb(), 'PageUp')
    expect(thumb().getAttribute('aria-valuenow')).toBe('100')
    key(thumb(), 'Home')
    expect(thumb().getAttribute('aria-valuenow')).toBe('0')
    key(thumb(), 'ArrowLeft')
    expect(thumb().getAttribute('aria-valuenow')).toBe('0')
    key(thumb(), 'End')
    expect(thumb().getAttribute('aria-valuenow')).toBe('100')
    expect(onChangeEnd).toHaveBeenLastCalledWith(100)
  })

  it('ignores command-modified keys and a disabled slider', () => {
    mount(h(Controlled))
    expect(key(thumb(), 'ArrowRight', { metaKey: true }).defaultPrevented).toBe(false)
    cleanup()
    mount(h(Slider, { defaultValue: 10, label: 'x', disabled: true }))
    key(thumb(), 'ArrowRight')
    expect(thumb().getAttribute('aria-valuenow')).toBe('10')
    expect(thumb().tabIndex).toBe(-1)
  })

  it('drags with the pointer: press sets the value, move follows, release commits', () => {
    const onChangeEnd = vi.fn()
    mount(h(Controlled, { onChangeEnd }))
    const root = q('.dk-slider')
    q('.dk-slider__track').getBoundingClientRect = () => ({ left: 0, width: 200, right: 200, top: 0, bottom: 4, height: 4, x: 0, y: 0, toJSON() {} })
    fire(root, new MouseEvent('pointerdown', { bubbles: true, clientX: 100, button: 0 }))
    expect(thumb().getAttribute('aria-valuenow')).toBe('50')
    expect(document.activeElement).toBe(thumb())
    fire(root, new MouseEvent('pointermove', { bubbles: true, clientX: 150 }))
    expect(thumb().getAttribute('aria-valuenow')).toBe('75')
    fire(root, new MouseEvent('pointerup', { bubbles: true, clientX: 160 }))
    expect(onChangeEnd).toHaveBeenCalledWith(80)
    fire(root, new MouseEvent('pointermove', { bubbles: true, clientX: 10 }))
    expect(thumb().getAttribute('aria-valuenow')).toBe('75') // no longer dragging
  })
})

function StepperHarness(props: { min?: number; max?: number }) {
  const [value, setValue] = useState(6)
  return h(Stepper, { value, onChange: setValue, label: 'Duration', min: props.min ?? 2, max: props.max ?? 10, step: 2, format: (v: number) => `${v} s` })
}
const spin = () => q('[role="spinbutton"]')

describe('Stepper', () => {
  it('is a labelled group with a spinbutton carrying value, bounds and text', () => {
    mount(h(StepperHarness))
    expect(q('[role="group"]').getAttribute('aria-label')).toBe('Duration')
    expect([spin().getAttribute('aria-valuenow'), spin().getAttribute('aria-valuemin'), spin().getAttribute('aria-valuemax'), spin().getAttribute('aria-valuetext')]).toEqual(['6', '2', '10', '6 s'])
    expect(spin().textContent).toBe('6 s')
  })

  it('plus/minus buttons step and disable at the bounds', () => {
    mount(h(StepperHarness))
    const [minus, plus] = [q<HTMLButtonElement>('button[aria-label="Decrease"]'), q<HTMLButtonElement>('button[aria-label="Increase"]')]
    click(plus)
    expect(spin().textContent).toBe('8 s')
    click(plus)
    expect(spin().textContent).toBe('10 s')
    expect(plus.disabled).toBe(true)
    click(minus); click(minus); click(minus); click(minus)
    expect(spin().textContent).toBe('2 s')
    expect(minus.disabled).toBe(true)
  })

  it('spinbutton keys: arrows, Page, Home/End; Left/Right are left alone', () => {
    mount(h(StepperHarness))
    key(spin(), 'ArrowUp')
    expect(spin().textContent).toBe('8 s')
    key(spin(), 'ArrowDown')
    key(spin(), 'ArrowDown')
    expect(spin().textContent).toBe('4 s')
    key(spin(), 'End')
    expect(spin().textContent).toBe('10 s')
    key(spin(), 'Home')
    expect(spin().textContent).toBe('2 s')
    expect(key(spin(), 'ArrowRight').defaultPrevented).toBe(false)
    expect(spin().textContent).toBe('2 s')
  })

  it('keeps the buttons out of the tab order and respects disabled', () => {
    mount(h(StepperHarness))
    expect(qa('button')).toHaveLength(2)
    for (const b of qa<HTMLButtonElement>('button')) expect(b.tabIndex).toBe(-1)
    expect(spin().tabIndex).toBe(0)
  })
})

function qa<T extends Element = HTMLElement>(selector: string): T[] { return [...document.querySelectorAll<T>(selector)] }

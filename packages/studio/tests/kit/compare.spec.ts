// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CompareSlider } from '../../src/kit/CompareSlider.tsx'
import type { CompareSliderProps } from '../../src/kit/CompareSlider.tsx'
import { cleanup, click, fire, h, key, mount, q, qa } from './helpers.ts'

afterEach(cleanup)

const props = (extra: Partial<CompareSliderProps> = {}): CompareSliderProps => ({
  before: 'before.png', after: 'after.png', beforeLabel: 'Before · 1536 × 1024', afterLabel: 'After · 4×', beforeAlt: 'Original', afterAlt: 'Enhanced', ...extra,
})
const divider = () => q('[role="slider"]')

describe('CompareSlider: slider mode', () => {
  it('stacks both images, tags them and exposes the divider as a slider', () => {
    mount(h(CompareSlider, props()))
    expect(qa<HTMLImageElement>('img').map((i) => i.getAttribute('src'))).toEqual(['after.png', 'before.png'])
    expect(qa('.dk-compare__tag').map((t) => t.textContent)).toEqual(['Before · 1536 × 1024', 'After · 4×'])
    const d = divider()
    expect(d.getAttribute('aria-label')).toBe('Comparison position')
    expect([d.getAttribute('aria-valuemin'), d.getAttribute('aria-valuemax'), d.getAttribute('aria-valuenow')]).toEqual(['0', '100', '50'])
    expect(q('.dk-compare').style.getPropertyValue('--dk-compare-pos')).toBe('50%')
  })

  it('arrows move 1, Shift+arrows 10, Page keys 10, Home/End to the ends', () => {
    const onPositionChange = vi.fn()
    mount(h(CompareSlider, props({ defaultPosition: 52, onPositionChange })))
    key(divider(), 'ArrowRight')
    expect(divider().getAttribute('aria-valuenow')).toBe('53')
    key(divider(), 'ArrowLeft')
    key(divider(), 'ArrowLeft')
    expect(divider().getAttribute('aria-valuenow')).toBe('51')
    key(divider(), 'ArrowRight', { shiftKey: true })
    expect(divider().getAttribute('aria-valuenow')).toBe('60')
    key(divider(), 'PageDown')
    expect(divider().getAttribute('aria-valuenow')).toBe('50')
    key(divider(), 'Home')
    expect(divider().getAttribute('aria-valuenow')).toBe('0')
    key(divider(), 'End')
    expect(divider().getAttribute('aria-valuenow')).toBe('100')
    expect(onPositionChange).toHaveBeenCalled()
    expect(q('.dk-compare').style.getPropertyValue('--dk-compare-pos')).toBe('100%')
  })

  it('drags the divider with the pointer and focuses it', () => {
    mount(h(CompareSlider, props()))
    const stage = q('.dk-compare')
    stage.getBoundingClientRect = () => ({ left: 0, width: 400, right: 400, top: 0, bottom: 200, height: 200, x: 0, y: 0, toJSON() {} })
    fire(stage, new MouseEvent('pointerdown', { bubbles: true, clientX: 100, button: 0 }))
    expect(divider().getAttribute('aria-valuenow')).toBe('25')
    expect(document.activeElement).toBe(divider())
    fire(stage, new MouseEvent('pointermove', { bubbles: true, clientX: 300 }))
    expect(divider().getAttribute('aria-valuenow')).toBe('75')
    fire(stage, new MouseEvent('pointerup', { bubbles: true, clientX: 300 }))
    fire(stage, new MouseEvent('pointermove', { bubbles: true, clientX: 0 }))
    expect(divider().getAttribute('aria-valuenow')).toBe('75')
  })

  it('works controlled', () => {
    const onPositionChange = vi.fn()
    mount(h(CompareSlider, props({ position: 30, onPositionChange })))
    key(divider(), 'ArrowRight')
    expect(onPositionChange).toHaveBeenCalledWith(31)
    expect(divider().getAttribute('aria-valuenow')).toBe('30')
  })

  it('accepts elements instead of URLs', () => {
    mount(h(CompareSlider, props({ before: h('video', { id: 'v1' }), after: h('video', { id: 'v2' }) })))
    expect(document.querySelector('#v1')).not.toBeNull()
    expect(document.querySelector('#v2')).not.toBeNull()
  })
})

describe('CompareSlider: modes', () => {
  it('side-by-side renders two captioned panes and no divider', () => {
    mount(h(CompareSlider, props({ mode: 'side-by-side' })))
    expect(qa('figure')).toHaveLength(2)
    expect(qa('figcaption').map((c) => c.textContent)).toEqual(['Before · 1536 × 1024', 'After · 4×'])
    expect(document.querySelector('[role="slider"]')).toBeNull()
  })

  it('single shows one image with a pressed before/after toggle', () => {
    const onSideChange = vi.fn()
    mount(h(CompareSlider, props({ mode: 'single', defaultSide: 'after', onSideChange })))
    expect(q<HTMLImageElement>('img').getAttribute('src')).toBe('after.png')
    const toggles = qa<HTMLButtonElement>('.dk-compare__toggle button')
    expect(toggles.map((t) => t.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
    click(toggles[0] as HTMLElement)
    expect(onSideChange).toHaveBeenCalledWith('before')
    expect(q<HTMLImageElement>('img').getAttribute('src')).toBe('before.png')
  })

  it('the mode switch changes mode and reports it', () => {
    const onModeChange = vi.fn()
    mount(h(CompareSlider, props({ modeSwitch: true, onModeChange })))
    const buttons = qa<HTMLButtonElement>('.dk-compare__mode')
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Slider', 'Side by side', 'Single'])
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false'])
    click(buttons[1] as HTMLElement)
    expect(onModeChange).toHaveBeenCalledWith('side-by-side')
    expect(qa('figure')).toHaveLength(2)
    click(qa<HTMLButtonElement>('.dk-compare__mode')[2] as HTMLElement)
    expect(qa('.dk-compare__toggle')).toHaveLength(1)
    click(qa<HTMLButtonElement>('.dk-compare__mode')[0] as HTMLElement)
    expect(document.querySelector('[role="slider"]')).not.toBeNull()
  })
})

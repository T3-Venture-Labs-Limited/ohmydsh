// @vitest-environment jsdom
// @vitest-environment-options {"url":"http://localhost/"}
import { createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Dock, nextMode } from '../../../src/client/page/Dock.js'
import { MODES, type Mode } from '../../../src/client/page/studio-store.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('nextMode', () => {
  it('walks and wraps', () => {
    expect(nextMode('image', 'ArrowRight')).toBe('video')
    expect(nextMode('gallery', 'ArrowRight')).toBe('image')
    expect(nextMode('image', 'ArrowLeft')).toBe('gallery')
    expect(nextMode('edit', 'Home')).toBe('image')
    expect(nextMode('edit', 'End')).toBe('gallery')
    expect(nextMode('edit', 'ArrowDown')).toBe('enhance')
  })
})

describe('Dock', () => {
  let host: HTMLDivElement
  let root: Root
  let current: Mode
  const render = (): void => { act(() => { root.render(h(Dock, { mode: current, onChange: (m: Mode) => { current = m; render() } })) }) }
  beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); current = 'image'; render() })
  afterEach(() => { act(() => { root.unmount() }); host.remove() })

  const tabs = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
  const press = (el: Element, key: string): void => { act(() => { el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) }) }

  it('renders the six modes in order with Gallery after a separator, as a labelled tablist', () => {
    expect(host.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Studio mode')
    expect(tabs().map((t) => t.textContent)).toEqual(['Image', 'Video', 'Edit', 'Enhance', 'Restyle', 'Gallery'])
    expect(tabs().map((t) => t.dataset['mode'])).toEqual([...MODES])
    expect(host.querySelectorAll('.sv-dock-sep')).toHaveLength(1)
    expect(tabs()[5]!.previousElementSibling?.className).toBe('sv-dock-sep')
  })

  it('marks the selected mode and makes it the only tab stop', () => {
    expect(tabs().map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false', 'false', 'false'])
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1, -1, -1, -1])
    expect(tabs()[0]!.classList.contains('is-selected')).toBe(true)
  })

  it('arrow keys switch mode, move focus with it and wrap; Home/End jump', () => {
    tabs()[0]!.focus()
    press(tabs()[0]!, 'ArrowRight')
    expect(current).toBe('video')
    expect(document.activeElement).toBe(tabs()[1])
    press(tabs()[1]!, 'End')
    expect(current).toBe('gallery')
    press(tabs()[5]!, 'ArrowRight')
    expect(current).toBe('image')
    press(tabs()[0]!, 'ArrowLeft')
    expect(current).toBe('gallery')
    press(tabs()[5]!, 'Home')
    expect(current).toBe('image')
  })

  it('clicking selects; other keys do nothing', () => {
    act(() => { tabs()[3]!.click() })
    expect(current).toBe('enhance')
    press(tabs()[3]!, 'a')
    expect(current).toBe('enhance')
  })
})

// Minimal React + jsdom test harness for the kit (no testing-library in this repo): mount, fire events, flush effects.
import { act, createElement } from 'react'
import type { ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

export const h = createElement

const mounted: { root: Root; container: HTMLElement }[] = []

export interface Mounted {
  container: HTMLElement
  render: (node: ReactElement) => void
  unmount: () => void
}

export function mount(node: ReactElement): Mounted {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  mounted.push({ root, container })
  const render = (next: ReactElement): void => { act(() => root.render(next)) }
  render(node)
  return { container, render, unmount: () => act(() => root.unmount()) }
}

/** Unmount everything and clear the document; call from afterEach. */
export function cleanup(): void {
  for (const { root, container } of mounted.splice(0)) {
    act(() => root.unmount())
    container.remove()
  }
  document.body.innerHTML = ''
  document.head.querySelectorAll('style[data-dk-styles]').forEach((style) => style.remove())
}

export function fire(target: Element | Window | Document, event: Event): boolean {
  let result = true
  act(() => { result = target.dispatchEvent(event) })
  return result
}

/** A pointer click (`detail` 1); pass `detail: 0` for the click a browser synthesises from Enter/Space. */
export function click(target: Element, init: MouseEventInit = {}): void {
  const base = { bubbles: true, cancelable: true, detail: 1, ...init }
  fire(target, new MouseEvent('pointerdown', base))
  fire(target, new MouseEvent('mousedown', base))
  fire(target, new MouseEvent('mouseup', base))
  fire(target, new MouseEvent('click', base))
}

export function key(target: Element | null, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const el = target ?? document.activeElement ?? document.body
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })
  fire(el, event)
  return event
}

/** Type into an input/textarea the way a browser does, so React's onChange fires. */
export function type(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const set = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  act(() => {
    set?.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

export function q<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(selector)
  if (el === null) throw new Error(`no element for ${selector}`)
  return el
}

export function qa<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] {
  return [...root.querySelectorAll<T>(selector)]
}

export async function flush(ms = 0): Promise<void> {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)) })
}

/** `el.focus()` inside act, so focus handlers that set state do not warn. */
export function focus(el: HTMLElement): void {
  act(() => el.focus())
}

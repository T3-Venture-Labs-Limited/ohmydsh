// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { AutoTextarea } from '../../src/kit/AutoTextarea.tsx'
import { cleanup, fire, h, key, mount, q, type } from './helpers.ts'

afterEach(cleanup)

const area = () => q<HTMLTextAreaElement>('textarea')

function Controlled(props: Record<string, unknown>) {
  const [value, setValue] = useState('')
  return h(AutoTextarea, { value, onValueChange: setValue, ...props })
}

describe('AutoTextarea', () => {
  it('reports value changes, controlled and uncontrolled', () => {
    const onValueChange = vi.fn()
    mount(h(AutoTextarea, { onValueChange }))
    type(area(), 'hello')
    expect(onValueChange).toHaveBeenCalledWith('hello')
    expect(area().value).toBe('hello')
    cleanup()
    mount(h(Controlled))
    type(area(), 'abc')
    expect(area().value).toBe('abc')
  })

  it('grows to the content and caps at maxHeight, then scrolls', () => {
    mount(h(Controlled, { maxHeight: 100 }))
    const el = area()
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 60 })
    type(el, 'a\nb')
    expect(el.style.height).toBe('60px')
    expect(el.style.overflowY).toBe('hidden')
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 400 })
    type(el, 'a\nb\nc')
    expect(el.style.height).toBe('100px')
    expect(el.style.overflowY).toBe('auto')
  })

  it('Enter submits with the current value; Shift+Enter does not', () => {
    const onSubmit = vi.fn()
    mount(h(Controlled, { onSubmit }))
    type(area(), 'draw a fox')
    const enter = key(area(), 'Enter')
    expect(enter.defaultPrevented).toBe(true)
    expect(onSubmit).toHaveBeenCalledWith('draw a fox', expect.anything())
    onSubmit.mockClear()
    const shift = key(area(), 'Enter', { shiftKey: true })
    expect(shift.defaultPrevented).toBe(false)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('does not submit while an IME composition is open or just ended', () => {
    const onSubmit = vi.fn()
    mount(h(Controlled, { onSubmit }))
    key(area(), 'Enter', { isComposing: true })
    expect(onSubmit).not.toHaveBeenCalled()
    fire(area(), new CompositionEvent('compositionstart', { bubbles: true }))
    key(area(), 'Enter')
    expect(onSubmit).not.toHaveBeenCalled()
    fire(area(), new CompositionEvent('compositionend', { bubbles: true }))
    key(area(), 'Enter') // Safari: keydown right after compositionend
    expect(onSubmit).not.toHaveBeenCalled()
    key(area(), 'Enter', { keyCode: 229 })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('mod-enter mode: Enter is a newline, Cmd/Ctrl+Enter submits', () => {
    const onSubmit = vi.fn()
    mount(h(Controlled, { onSubmit, submitOn: 'mod-enter' }))
    expect(key(area(), 'Enter').defaultPrevented).toBe(false)
    expect(onSubmit).not.toHaveBeenCalled()
    key(area(), 'Enter', { metaKey: true })
    expect(onSubmit).toHaveBeenCalledTimes(1)
    key(area(), 'Enter', { ctrlKey: true })
    expect(onSubmit).toHaveBeenCalledTimes(2)
  })

  it('passes pasted files to onPasteFiles and suppresses the paste', () => {
    const onPasteFiles = vi.fn()
    mount(h(Controlled, { onPasteFiles }))
    const file = new File(['x'], 'shot.png', { type: 'image/png' })
    const event = new Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData?: unknown }
    event.clipboardData = { files: [file], getData: () => '' }
    fire(area(), event)
    expect(onPasteFiles).toHaveBeenCalledWith([file], expect.anything())
    expect(event.defaultPrevented).toBe(true)
  })

  it('leaves plain-text pastes alone', () => {
    const onPasteFiles = vi.fn()
    mount(h(Controlled, { onPasteFiles }))
    const event = new Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData?: unknown }
    event.clipboardData = { files: [], getData: () => 'text' }
    fire(area(), event)
    expect(onPasteFiles).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
  })

  it('accepts dropped files and shows a dragging state while files hover', () => {
    const onDropFiles = vi.fn()
    mount(h(Controlled, { onDropFiles }))
    const file = new File(['x'], 'ref.png', { type: 'image/png' })
    const dt = { types: ['Files'], files: [file] }
    const drag = (type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true }) as Event & { dataTransfer?: unknown }
      event.dataTransfer = dt
      fire(area(), event)
      return event
    }
    drag('dragenter')
    expect(area().hasAttribute('data-dragging')).toBe(true)
    expect(drag('dragover').defaultPrevented).toBe(true)
    const drop = drag('drop')
    expect(onDropFiles).toHaveBeenCalledWith([file], expect.anything())
    expect(drop.defaultPrevented).toBe(true)
    expect(area().hasAttribute('data-dragging')).toBe(false)
  })

  it('forwards its ref to the textarea', () => {
    let node: HTMLTextAreaElement | null = null
    mount(h(AutoTextarea, { ref: (el: HTMLTextAreaElement | null) => { node = el } }))
    expect(node).toBe(area())
  })
})

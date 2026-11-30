// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import { Chip } from '../../src/kit/index.js'

describe('tsx specs', () => {
  it('render JSX', () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const host = document.createElement('div'); document.body.append(host)
    const root = createRoot(host)
    act(() => { root.render(<Chip>Hello</Chip>) })
    expect(host.textContent).toContain('Hello')
    act(() => { root.unmount() })
  })
})

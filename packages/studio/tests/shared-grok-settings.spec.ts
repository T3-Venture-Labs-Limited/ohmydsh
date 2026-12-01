import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement, ReactNode } from 'react'
import { ImageGenerationSettingsCard } from '../src/client/index.js'

// Same hook-less harness as settings-card.spec.ts: render the card function,
// then place the login status the host route would have reported straight
// into its state slot.
const hooks = vi.hoisted(() => ({ values: [] as unknown[], cursor: 0 }))
vi.mock('react', async importOriginal => {
  const react = await importOriginal<typeof import('react')>()
  return {
    ...react,
    useEffect() { /* effects (host subscriptions, status polling) are outside this harness */ },
    useState(initial: unknown) {
      const index = hooks.cursor++
      if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? initial() : initial
      return [hooks.values[index], (next: unknown) => {
        hooks.values[index] = typeof next === 'function' ? next(hooks.values[index]) : next
      }]
    },
  }
})

type Element = ReactElement<Record<string, any>>
function elements(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (node === null || typeof node !== 'object' || !('props' in node)) return []
  const element = node as Element
  return [element, ...elements(element.props.children)]
}
function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join('')
  if (node === null || typeof node === 'boolean' || node === undefined) return ''
  if (typeof node !== 'object') return String(node)
  return 'props' in node ? text((node as Element).props.children) : ''
}

function card() {
  const props = {
    scope: { getSnapshot: () => ({ writable: true, value: {}, status: 'ready', mode: 'host' }), subscribe: vi.fn(), set: vi.fn(async () => true) },
    credentials: { describe: vi.fn(), set: vi.fn() },
    credentialsAvailable: () => true,
    locale: { getSnapshot: () => ({ active: 'en' }) },
  } as unknown as Parameters<typeof ImageGenerationSettingsCard>[0]
  const render = () => { hooks.cursor = 0; return ImageGenerationSettingsCard(props) }
  const row = (provider: string) => elements(render()).find(el => el.key === provider && el.props.className?.startsWith('dsh-st-provider-row'))!
  render()
  const setStatus = (value: Record<string, unknown>) => {
    const index = hooks.values.findIndex(slot => typeof slot === 'object' && slot !== null && 'grok-sub' in slot && 'state' in ((slot as Record<string, any>)['grok-sub'] ?? {}))
    hooks.values[index] = value
  }
  const open = (provider: string) => elements(row(provider)).find(el => el.props.className === 'dsh-st-provider-head')!.props.onClick()
  open('grok-sub')
  const bodyText = () => text(row('grok-sub'))
  const buttons = () => elements(row('grok-sub')).filter(el => el.type === 'button' && /dsh-st-(save|btn-secondary)/.test(el.props.className ?? '')).map(el => text(el))
  return { setStatus, bodyText, buttons }
}

describe('settings card Grok subscription row', () => {
  beforeEach(() => { hooks.values = []; hooks.cursor = 0 })

  it('shows the shared Subscriptions login and offers no own sign-in or sign-out', () => {
    const view = card()
    view.setStatus({ 'grok-sub': { state: 'logged-in', email: 'user@example.com', source: 'subscriptions' }, 'google-sub': { state: 'logged-out' } })
    expect(view.bodyText()).toContain('Using your Grok login from Subscriptions: user@example.com')
    expect(view.buttons()).not.toContain('Sign in')
    expect(view.buttons()).not.toContain('Sign out')
    expect(view.buttons()).toContain('Test connection')
  })

  it('keeps today\'s own sign-out for a Studio-held login', () => {
    const view = card()
    view.setStatus({ 'grok-sub': { state: 'logged-in', email: 'own@example.com', source: 'own' }, 'google-sub': { state: 'logged-out' } })
    expect(view.bodyText()).toContain('Signed in: own@example.com')
    expect(view.bodyText()).not.toContain('from Subscriptions')
    expect(view.buttons()).toContain('Sign out')
  })

  it('keeps today\'s own sign-in when there is no login at all', () => {
    const view = card()
    view.setStatus({ 'grok-sub': { state: 'logged-out' }, 'google-sub': { state: 'logged-out' } })
    expect(view.bodyText()).toContain('Not signed in')
    expect(view.buttons()).toContain('Sign in')
  })
})

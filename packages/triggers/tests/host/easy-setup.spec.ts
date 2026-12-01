// @vitest-environment node
// Agent-driven setup of event-triggered automations: discovery (triggers_sources), Composio trigger config,
// Composio allowlists for unattended runs, the runs tool and failure notifications.
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { validateJsonSchemaValue } from '@deepseek-ai/dsh-tools'
import { configFields, WARN_NO_RUN_POLICY, type ComposioServiceLike } from '../../src/host/composio.ts'
import { TriggersEngine } from '../../src/host/engine.ts'
import { RunLauncher, type AgentLike, type LauncherDeps } from '../../src/host/launcher.ts'
import { COMPOSIO_RUN_TOOLS, TurnPins, type ComposioRunPolicy } from '../../src/host/pin.ts'
import { TriggersStore } from '../../src/host/store.ts'
import { triggerTools } from '../../src/host/tools.ts'
import { parseSlugList, parseTriggerConfig, ValidationError } from '../../src/host/validate.ts'
import { draftFrom, toRequest } from '../../src/client/model.ts'
import { automation, log, tempDir, until } from './helpers.ts'

let dir: string; let cleanup: () => Promise<void>
beforeEach(async () => { ({ dir, cleanup } = await tempDir('triggers-easy-')) })
afterEach(async () => { await cleanup() })

const SLACK_CONFIG_SCHEMA = {
  properties: {
    channel_id: { description: 'Specific channel to watch. Null = all channels.', title: 'Channel Id', type: 'string' },
    channel_type: { enum: ['channel', 'group', 'mpim'], type: 'string' },
    is_bot_message: { anyOf: [{ type: 'boolean' }, { type: 'null' }], default: null },
  },
  required: ['channel_id'],
  type: 'object',
}

function fakeComposio(opts: { runPolicy?: boolean; listener?: string } = {}) {
  let n = 0
  const instances = new Map<string, { slug: string; account: string; config: string }>()
  const policies = new Map<string, ComposioRunPolicy>()
  const svc: ComposioServiceLike & { instances: typeof instances; policies: typeof policies } = {
    instances, policies,
    connections: vi.fn(async () => [
      { slug: 'slack', name: 'Slack', accounts: [{ id: 'ca_slack', wordId: 'juice-two', alias: null, displayName: 'alex', status: 'ACTIVE' }] },
      { slug: 'gmail', name: 'Gmail', accounts: [{ id: 'ca_mail', wordId: 'snug', alias: 'work', status: 'ACTIVE' }] },
    ]),
    triggerTypes: vi.fn(async (toolkit: string) => [{ slug: 'SLACK_CHANNEL_MESSAGE_RECEIVED', name: 'Channel Message Received', description: `msg (${toolkit})`, instructions: 'scopes', config: SLACK_CONFIG_SCHEMA }]),
    // Composio upserts: the same slug + account + config gives the same instance.
    ensureTrigger: vi.fn(async (slug: string, account: string, config: Record<string, unknown> = {}) => {
      const key = JSON.stringify(config)
      for (const [id, i] of instances) if (i.slug === slug && i.account === account && i.config === key) return id
      const id = `ti_${String(++n)}`
      instances.set(id, { slug, account, config: key })
      return id
    }),
    releaseTrigger: vi.fn(async (id: string) => { instances.delete(id) }),
    setTriggerEnabled: vi.fn(async () => {}),
    listenerState: vi.fn(() => ({ state: opts.listener ?? 'live', lastEventAt: null, lastError: null })),
    ...(opts.runPolicy === false ? {} : { setRunPolicy: vi.fn((id: string, p: ComposioRunPolicy | undefined) => { if (p === undefined) policies.delete(id); else policies.set(id, p) }) }),
  }
  return svc
}

async function setup(composio?: ComposioServiceLike, extra: { deliver?: () => Promise<{ sessionId: string }>; notify?: (t: string, b: string) => void } = {}) {
  const store = new TriggersStore(join(dir, 'triggers')); await store.load()
  const engine = new TriggersEngine({
    store, deliver: extra.deliver ?? (async () => ({ sessionId: 's' })), origin: () => 'http://127.0.0.1:3080',
    hasAutomationModels: () => false, hasComposio: () => composio !== undefined, composio: () => composio,
    workspaces: () => [], defaultCwd: () => dir, log, ...(extra.notify === undefined ? {} : { notify: extra.notify }),
  })
  const tools = Object.fromEntries(triggerTools(engine).map((t) => [t.name, t])) as Record<string, { execute: (args: never, exec: never) => Promise<unknown>; output: { schema: unknown } }>
  return { store, engine, tools }
}

const slackBody = (extra: Record<string, unknown> = {}, target: Record<string, unknown> = {}) => ({
  name: 'agent-chat', prompt: 'Reply. {{event_fenced}}',
  source: { kind: 'composio', triggerSlug: 'SLACK_CHANNEL_MESSAGE_RECEIVED', connectedAccountId: 'ca_slack', triggerConfig: { channel_id: 'C0CHAT' }, ...extra },
  target: { cwd: dir, allowTools: ['SLACK_SEND_MESSAGE'], allowToolkits: ['slack'], ...target },
})

describe('validation', () => {
  it('triggerConfig accepts an object or JSON text, drops empty values, rejects the rest', () => {
    expect(parseTriggerConfig({ channel_id: 'C1', channel_type: '', x: null })).toEqual({ channel_id: 'C1' })
    expect(parseTriggerConfig('{"channel_id":"C1"}')).toEqual({ channel_id: 'C1' })
    expect(parseTriggerConfig('')).toBeUndefined()
    expect(parseTriggerConfig({})).toBeUndefined()
    expect(() => parseTriggerConfig('[1]')).toThrow(ValidationError)
    expect(() => parseTriggerConfig('not json')).toThrow(/JSON object/)
    expect(() => parseTriggerConfig({ big: 'x'.repeat(5000) })).toThrow(/too large/)
  })

  it('slug lists normalise case, de-duplicate, accept a comma string and reject junk', () => {
    expect(parseSlugList('slack_send_message, SLACK_SEND_MESSAGE ,', 'f', 'tool')).toEqual(['SLACK_SEND_MESSAGE'])
    expect(parseSlugList(['Slack', 'github'], 'f', 'toolkit')).toEqual(['slack', 'github'])
    expect(() => parseSlugList(['rm -rf'], 'f', 'tool')).toThrow(/not a tool slug/)
    expect(() => parseSlugList(42, 'f', 'tool')).toThrow(ValidationError)
  })

  it('configFields flattens a trigger config schema', () => {
    expect(configFields(SLACK_CONFIG_SCHEMA)).toEqual([
      { name: 'channel_id', type: 'string', required: true, description: 'Specific channel to watch. Null = all channels.' },
      { name: 'channel_type', type: 'string', required: false, enum: ['channel', 'group', 'mpim'] },
      { name: 'is_bot_message', type: 'boolean', required: false },
    ])
    expect(configFields(undefined)).toEqual([])
  })
})

describe('saving a Composio automation', () => {
  it('creates the trigger with its config and stores allowlists; writey tools warn', async () => {
    const c = fakeComposio(); const { store, engine } = await setup(c)
    const r = await engine.save(slackBody())
    expect(c.ensureTrigger).toHaveBeenCalledWith('SLACK_CHANNEL_MESSAGE_RECEIVED', 'ca_slack', { channel_id: 'C0CHAT' })
    const saved = store.get(r.automation.id)
    expect(saved?.source).toMatchObject({ triggerConfig: { channel_id: 'C0CHAT' }, triggerInstanceId: 'ti_1' })
    expect(saved?.target.allowTools).toEqual(['SLACK_SEND_MESSAGE'])
    expect(saved?.target.allowToolkits).toEqual(['slack'])
    expect(r.warnings.some((w) => w.startsWith('SLACK_SEND_MESSAGE may act'))).toBe(true)
  })

  it('a changed config creates a new instance and releases the old one; same config keeps it', async () => {
    const c = fakeComposio(); const { store, engine } = await setup(c)
    const { automation: a } = await engine.save(slackBody())
    await engine.save({ ...slackBody(), id: a.id })
    expect(c.ensureTrigger).toHaveBeenCalledTimes(1)
    await engine.save({ ...slackBody({ triggerConfig: { channel_id: 'C0OTHER' } }), id: a.id })
    const s = store.get(a.id)?.source
    expect(s?.kind === 'composio' ? s.triggerInstanceId : undefined).toBe('ti_2')
    expect(c.releaseTrigger).toHaveBeenCalledWith('ti_1')
  })

  it('warns when the installed Composio plugin cannot apply allowlists, and when the listener is down', async () => {
    const c = fakeComposio({ runPolicy: false, listener: 'error' }); const { engine } = await setup(c)
    const r = await engine.save(slackBody())
    expect(r.warnings).toContain(WARN_NO_RUN_POLICY)
    expect(r.warnings.some((w) => w.includes('listener is "error"'))).toBe(true)
  })
})

describe('agent tools', () => {
  it('triggers_sources lists accounts, listener and webhook; with a toolkit also trigger types + config fields', async () => {
    const c = fakeComposio(); const { tools } = await setup(c)
    const all = await tools['triggers_sources']!.execute({} as never, {} as never) as { sources: Record<string, unknown> }
    expect(validateJsonSchemaValue(tools['triggers_sources']!.output.schema as never, all)).toEqual([])
    expect(all.sources).toMatchObject({
      composio: { available: true, canAllowTools: true, listener: { state: 'live' }, toolkits: [{ slug: 'slack', accounts: [{ id: 'ca_slack' }] }, { slug: 'gmail' }] },
      webhook: { urlPattern: 'http://127.0.0.1:3080/hooks/<automation-id>' },
    })
    expect(all.sources['triggerTypes']).toBeUndefined()
    const slack = await tools['triggers_sources']!.execute({ toolkit: 'Slack' } as never, {} as never) as { sources: { composio: { toolkits: unknown[] }; triggerTypes: { slug: string; config: { name: string; required: boolean }[] }[] } }
    expect(slack.sources.composio.toolkits).toHaveLength(1)
    expect(slack.sources.triggerTypes[0]?.slug).toBe('SLACK_CHANNEL_MESSAGE_RECEIVED')
    expect(slack.sources.triggerTypes[0]?.config[0]).toMatchObject({ name: 'channel_id', required: true })
  })

  it('triggers_sources without Composio still describes webhook and file sources', async () => {
    const { tools } = await setup(undefined)
    const out = await tools['triggers_sources']!.execute({} as never, {} as never) as { sources: { composio: { available: boolean } } }
    expect(out.sources.composio.available).toBe(false)
  })

  it('triggers_save via the tool accepts allowlists as a comma string; triggers_runs reports failures', async () => {
    const c = fakeComposio()
    const notify = vi.fn()
    const { engine, tools } = await setup(c, { deliver: async () => { throw new Error('boom') }, notify })
    const out = await tools['triggers_save']!.execute(slackBody({}, { allowTools: 'slack_send_message' }) as never, {} as never) as { automation: { id: string; target: { allowTools: string[] } } }
    expect(out.automation.target.allowTools).toEqual(['SLACK_SEND_MESSAGE'])
    await engine.ingest({ source: 'composio', triggerSlug: 'SLACK_CHANNEL_MESSAGE_RECEIVED', triggerInstanceId: 'ti_1', eventId: 'ev1', data: { text: 'hi' } })
    await until(() => engine.runs(5).some((r) => r.status === 'failed'))
    const runs = await tools['triggers_runs']!.execute({ id: out.automation.id } as never, {} as never) as { runs: { status: string; error: string }[] }
    expect(validateJsonSchemaValue(tools['triggers_runs']!.output.schema as never, runs)).toEqual([])
    expect(runs.runs[0]).toMatchObject({ status: 'failed', error: 'boom' })
    expect(notify).toHaveBeenCalledWith('Trigger run failed: agent-chat', 'boom')
  })
})

// ---------- launcher + pins ----------
type FakeAgent = AgentLike & { guards: ((e: { name: string }) => string | undefined)[]; mode: string }
function agent(id: string, mode = 'workspace-write'): FakeAgent {
  const a: FakeAgent = {
    id, status: 'idle', mode, guards: [],
    ctx: { tools: { guard: (g) => { a.guards.push(g); return () => { a.guards = a.guards.filter((x) => x !== g) } } }, effect: (fn) => { fn() } },
    session: { append: (t, d) => { if (t === 'sandbox/mode') a.mode = (d as { mode: string }).mode } },
    model: { current: () => undefined, select: () => {} },
    followup: () => {},
  }
  return a
}
function launcher(pins: TurnPins, agents: Map<string, FakeAgent>): RunLauncher {
  const d: LauncherDeps = {
    controller: () => ({ create: async ({ sessionId }) => { agents.set(sessionId, agent(sessionId)) }, resolveAgent: async (id) => ({ agent: agents.get(id) as FakeAgent }) }),
    liveAgent: (id) => agents.get(id), archived: () => false, makeMessage: (text) => ({ text }), flush: async () => true,
    rename: () => {}, attachWorkspace: async () => {}, applyModel: () => false, currentMode: (a) => (a as FakeAgent).mode,
    pinTurn: (a, policy) => { pins.apply(a, a.id, policy) }, queue: { items: {}, save: async () => {} },
    automation: () => undefined, setReuseSession: async () => {}, onQueueResult: () => {}, log,
  }
  return new RunLauncher(d)
}

describe('Composio allowlist in a trigger run', () => {
  it('read-only run with an allowlist: guard lets composio_* through, policy installed, both lifted by a human turn', async () => {
    const policies = new Map<string, ComposioRunPolicy | undefined>()
    const pins = new TurnPins({ currentMode: (x) => (x as FakeAgent).mode, log, setComposioPolicy: (id, p) => { policies.set(id, p); return true } })
    const agents = new Map<string, FakeAgent>()
    const a = automation({ target: { allowTools: ['SLACK_SEND_MESSAGE'], allowToolkits: ['slack'] } })
    await launcher(pins, agents).launchNew(a, { runId: 'r1', text: 'x', title: 'T' }, 's1')
    const chat = agents.get('s1') as FakeAgent
    expect(policies.get('s1')).toEqual({ allowTools: ['SLACK_SEND_MESSAGE'], allowToolkits: ['slack'] })
    for (const name of COMPOSIO_RUN_TOOLS) expect(chat.guards[0]?.({ name })).toBeUndefined()
    expect(chat.guards[0]?.({ name: 'composio_link' })).toMatch(/not available/)
    expect(chat.guards[0]?.({ name: 'bash' })).toMatch(/not available/)
    pins.onClaimed(chat, { source: { kind: 'user' } })
    expect(chat.guards).toHaveLength(0)
    expect(policies.get('s1')).toBeUndefined()
  })

  it('without an allowlist composio_* stay blocked and no policy is set', async () => {
    const setComposioPolicy = vi.fn(() => true)
    const pins = new TurnPins({ currentMode: (x) => (x as FakeAgent).mode, log, setComposioPolicy })
    const agents = new Map<string, FakeAgent>()
    await launcher(pins, agents).launchNew(automation(), { runId: 'r1', text: 'x', title: 'T' }, 's1')
    expect((agents.get('s1') as FakeAgent).guards[0]?.({ name: 'composio_execute' })).toMatch(/not available/)
    expect(setComposioPolicy).not.toHaveBeenCalled()
  })

  it('tools "standard" with an allowlist: no guard, but the policy is installed', async () => {
    const policies = new Map<string, ComposioRunPolicy | undefined>()
    const pins = new TurnPins({ currentMode: (x) => (x as FakeAgent).mode, log, setComposioPolicy: (id, p) => { policies.set(id, p); return true } })
    const agents = new Map<string, FakeAgent>()
    await launcher(pins, agents).launchNew(automation({ target: { tools: 'standard', allowTools: ['GITHUB_CREATE_AN_ISSUE'] } }), { runId: 'r1', text: 'x', title: 'T' }, 's1')
    expect((agents.get('s1') as FakeAgent).guards).toHaveLength(0)
    expect(policies.get('s1')).toEqual({ allowTools: ['GITHUB_CREATE_AN_ISSUE'], allowToolkits: [] })
  })
})

describe('allowlist hardening', () => {
  it('a later delivery without an allowlist clears the earlier one and closes composio_* again', () => {
    const policies = new Map<string, ComposioRunPolicy | undefined>()
    const pins = new TurnPins({ currentMode: (x) => (x as FakeAgent).mode, log, setComposioPolicy: (id, p) => { policies.set(id, p); return true } })
    const chat = agent('chat')
    pins.apply(chat, 'chat', { guard: true, composio: { allowTools: ['SLACK_SEND_MESSAGE'], allowToolkits: [] } })
    expect(chat.guards[0]?.({ name: 'composio_execute' })).toBeUndefined()
    pins.apply(chat, 'chat', { guard: true })
    expect(policies.get('chat')).toBeUndefined()
    expect(chat.guards[0]?.({ name: 'composio_execute' })).toMatch(/not available/)
  })

  it('composio_* stay closed when dsh-composio cannot apply the allowlist', () => {
    const pins = new TurnPins({ currentMode: (x) => (x as FakeAgent).mode, log, setComposioPolicy: () => false })
    const chat = agent('chat')
    pins.apply(chat, 'chat', { guard: true, composio: { allowTools: ['SLACK_SEND_MESSAGE'], allowToolkits: ['slack'] } })
    expect(chat.guards[0]?.({ name: 'composio_execute' })).toMatch(/not available/)
  })

  it('an allowlist narrowed to empty by a batched delivery closes composio_*', () => {
    const pins = new TurnPins({ currentMode: (x) => (x as FakeAgent).mode, log, setComposioPolicy: () => true })
    const chat = agent('chat')
    pins.apply(chat, 'chat', { guard: true, composio: { allowTools: ['SLACK_SEND_MESSAGE'], allowToolkits: [] } })
    pins.apply(chat, 'chat', { guard: true, composio: { allowTools: ['GITHUB_CREATE_AN_ISSUE'], allowToolkits: [] } })
    expect(chat.guards[0]?.({ name: 'composio_execute' })).toMatch(/not available/)
  })
})

describe('page draft', () => {
  it('round-trips trigger config and allowlists; invalid JSON is an error', () => {
    const view = { ...automation({ source: { kind: 'composio', triggerSlug: 'SLACK_CHANNEL_MESSAGE_RECEIVED', connectedAccountId: 'ca_slack', triggerConfig: { channel_id: 'C1' } }, target: { allowTools: ['SLACK_SEND_MESSAGE'], allowToolkits: ['slack'] } }), secretHint: null, lastRun: null }
    const d = draftFrom(view)
    expect(d.allowTools).toBe('SLACK_SEND_MESSAGE')
    const { request } = toRequest({ ...d, allowTools: 'slack_send_message, slack_add_reaction' })
    expect(request?.source).toMatchObject({ triggerConfig: { channel_id: 'C1' } })
    expect(request?.target.allowTools).toEqual(['SLACK_SEND_MESSAGE', 'SLACK_ADD_REACTION'])
    expect(request?.target.allowToolkits).toEqual(['slack'])
    expect(toRequest({ ...d, triggerConfig: '{nope' }).errors.triggerConfig).toBe('json')
  })
})

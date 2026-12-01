/**
 * Agent tools: triggers_sources (discover what can fire an automation), triggers_list, triggers_save, triggers_test,
 * triggers_runs, triggers_set_enabled, triggers_delete. They never return a webhook secret.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { AutomationView, RunRow } from '../shared/types.ts'
import type { TriggersEngine } from './engine.ts'

const text = (value: string): { type: 'text'; text: string }[] => [{ type: 'text', text: value }]

/**
 * Tool outputs must be lossless JSON: DSH rejects `undefined` anywhere in the value ("value is not lossless JSON").
 * Round-trip through JSON to drop undefined fields (and anything else JSON cannot hold).
 */
export const lossless = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

const summary = (a: AutomationView): Record<string, unknown> => lossless({
  id: a.id, name: a.name, enabled: a.enabled, description: a.description || undefined,
  createdAt: new Date(a.createdAt).toISOString(), updatedAt: new Date(a.updatedAt).toISOString(),
  prompt: a.prompt, maxEventChars: a.maxEventChars,
  source: a.source, webhookUrl: a.webhookUrl, hasSecret: a.secretHint !== null,
  target: { mode: a.target.mode, cwd: a.target.cwd, model: a.target.model, sandbox: a.target.sandbox, tools: a.target.tools, title: a.target.title, sessionId: a.target.sessionId, allowTools: a.target.allowTools, allowToolkits: a.target.allowToolkits },
  limits: a.limits, consecutiveFailures: a.consecutiveFailures,
  lastRun: a.lastRun === null ? null : runSummary(a.lastRun),
})
const runSummary = (r: RunRow): Record<string, unknown> => lossless({ runId: r.runId, at: new Date(r.at).toISOString(), status: r.status, reason: r.reason, summary: r.summary, sessionId: r.sessionId, error: r.error, test: r.test })

const SOURCE_DOC = 'Source object. webhook: {kind:"webhook", auth:"token"|"hmac-sha256"|"standard-webhooks"|"none", events:[]}; '
  + 'file: {kind:"file", path:"/abs/dir or ~/dir", pattern:"transcript.md" (glob on the file name), settleMs:8000, requireSibling?:{file,field,equals}}; '
  + 'composio: {kind:"composio", triggerSlug:"SLACK_CHANNEL_MESSAGE_RECEIVED", connectedAccountId:"ca_…" (from triggers_sources; the trigger is then created in Composio for you), triggerConfig?:{…} (the trigger type\'s config fields from triggers_sources, e.g. {channel_id:"C0…"}; omit for no filter)}. '
  + 'Never invent a triggerSlug, account id or config field: call triggers_sources first.'
const TARGET_DOC = 'Target object: {mode:"new"|"reuse", cwd:"/abs/workspace", model:null|{provider,model,reasoningEffort?}, sandbox:"read-only"|"workspace-write", tools:"read"|"standard", title:"Meeting: {{file.dirname}}", '
  + 'allowTools?:["SLACK_SEND_MESSAGE"] (Composio tool slugs the unattended run may execute without asking, e.g. to reply), allowToolkits?:["slack"] (toolkits whose READ-ONLY Composio tools run without asking)}. '
  + 'With tools:"read" the run gets read-only tools plus composio_execute/search/status when an allowlist is set; any Composio action outside the allowlist pauses for the user\'s approval, so list every action the run needs.'

export function triggerTools(engine: TriggersEngine) {
  const sources = defineTool({
    name: 'triggers_sources',
    description: 'Step 1 of setting up an event-triggered automation: list what can fire one. Returns the connected Composio accounts per toolkit (account ids for source.connectedAccountId), '
      + 'whether the Composio event listener is live, the webhook URL pattern and the file source. Pass toolkit (e.g. "slack", "gmail", "github") to also get its trigger types '
      + 'with their config fields (fill source.triggerConfig from these). Then call triggers_save, then triggers_test.',
    parameters: {
      toolkit: { type: 'string', description: 'Composio toolkit slug to list trigger types for, e.g. "slack". Omit for the overview.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { sources: { type: 'json', required: true } } },
      render: (_a: unknown, v: { sources: unknown }) => text(JSON.stringify(v.sources)),
    },
    timeoutMs: 60_000,
    async execute(args: { toolkit?: string }) {
      return { sources: lossless(await engine.sources(args.toolkit)) as never }
    },
  })
  const list = defineTool({
    name: 'triggers_list',
    description: 'List the Triggers automations (event → chat): source, target, enabled, last run, webhook URL. Secrets are never shown.',
    parameters: {},
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { paused: { type: 'boolean', required: true }, automations: { type: 'json', required: true } } },
      render: (_a: unknown, v: { paused: boolean; automations: unknown }) => text(JSON.stringify(v)),
    },
    async execute() {
      const state = engine.state()
      return { paused: state.paused, automations: state.automations.map(summary) as unknown as never }
    },
  })
  const save = defineTool({
    name: 'triggers_save',
    description: 'Create or update a Triggers automation (call triggers_sources first): when the source fires (webhook POST, new file, Composio event), a chat runs the prompt with the event fenced as untrusted data. '
      + 'To create: pass name, source, target and prompt. To update: pass id plus ONLY the fields to change (others keep their saved values; source/target/limits are merged one level deep). '
      + 'The prompt should contain {{event_fenced}}; variables: {{event.<path>}}, {{file.path}}, {{file.name}}, {{file.dirname}} (folder name), {{file.dir}} (folder path), {{received_at}}, {{automation}}. '
      + 'The webhook secret is never returned here: tell the user to copy it from the Triggers page (it is shown once there, or use Rotate).',
    parameters: {
      id: { type: 'string', description: 'Existing automation id to update. Omit to create.' },
      name: { type: 'string', description: 'Required when creating.' },
      description: { type: 'string' },
      enabled: { type: 'boolean' },
      source: { type: 'object', additionalProperties: true, description: SOURCE_DOC + ' Required when creating.' },
      target: { type: 'object', additionalProperties: true, description: TARGET_DOC + ' Required when creating.' },
      prompt: { type: 'string', description: 'Trusted instructions for the run. Required when creating. Say exactly what to do with the event, when to do nothing, and which Composio tool to call to act (the run has no other context).' },
      limits: { type: 'object', additionalProperties: true, description: '{maxPerHour (default 12), minIntervalSec (default 10)}' },
      maxEventChars: { type: 'integer', description: 'Event JSON passed to the model is truncated to this many characters (default 12000).' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { automation: { type: 'json', required: true }, warnings: { type: 'json', required: true }, note: { type: 'string' } } },
      render: (_a: unknown, v: { automation: unknown; warnings: unknown; note?: string }) => text(JSON.stringify(v)),
    },
    async execute(args: Record<string, unknown>) {
      const r = await engine.save(mergeUpdate(engine, args))
      const note = r.secret === undefined ? undefined : 'A webhook secret was generated. It is not shown to you: ask the user to open the Triggers page and copy it (or use Rotate secret).'
      return { automation: summary(r.automation) as never, warnings: lossless(r.warnings) as never, ...(note === undefined ? {} : { note }) }
    },
  })
  const test = defineTool({
    name: 'triggers_test',
    description: 'Fire an automation once with a sample event (bypasses limits, enabled and paused). Returns the run row; the run opens/wakes a chat like a real event.',
    parameters: {
      id: { type: 'string', required: true },
      payload: { type: 'json', description: 'Sample event data (webhook/composio). For file automations: {path:"/abs/file"} to use a specific file; default = the newest matching file.' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { run: { type: 'json', required: true } } },
      render: (_a: unknown, v: { run: unknown }) => text(JSON.stringify(v.run)),
    },
    timeoutMs: 60_000,
    async execute(args: { id: string; payload?: unknown }) {
      const row = await engine.test(args.id, args.payload)
      return { run: runSummary(row) as never }
    },
  })
  const runs = defineTool({
    name: 'triggers_runs',
    description: 'Recent runs (newest first) with status (delivered/queued/skipped/failed/rejected), skip reason, error and chat session id. Use it to check whether an automation fired and why it did not.',
    parameters: {
      id: { type: 'string', description: 'Only runs of this automation.' },
      limit: { type: 'integer', description: 'Max rows (default 20, max 100).' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { runs: { type: 'json', required: true } } },
      render: (_a: unknown, v: { runs: unknown }) => text(JSON.stringify(v.runs)),
    },
    async execute(args: { id?: string; limit?: number }) {
      const limit = Math.min(Math.max(Math.round(args.limit ?? 20), 1), 100)
      const rows = engine.runs(limit, args.id)
      return { runs: rows.map((r) => ({ ...runSummary(r), automationId: r.automationId, automationName: r.automationName, source: r.source })) as never }
    },
  })
  const setEnabled = defineTool({
    name: 'triggers_set_enabled',
    description: 'Enable or disable a Triggers automation without changing anything else.',
    parameters: { id: { type: 'string', required: true }, enabled: { type: 'boolean', required: true } },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string', required: true }, enabled: { type: 'boolean', required: true } } },
      render: (_a: unknown, v: { id: string; enabled: boolean }) => text(`${v.id} is now ${v.enabled ? 'enabled' : 'disabled'}.`),
    },
    async execute(args: { id: string; enabled: boolean }) {
      await engine.setEnabled(args.id, args.enabled)
      return { id: args.id, enabled: args.enabled }
    },
  })
  const remove = defineTool({
    name: 'triggers_delete',
    description: 'Delete a Triggers automation (its run history stays; chats it created are kept). Ask the user before deleting.',
    parameters: { id: { type: 'string', required: true } },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { deleted: { type: 'string', required: true } } },
      render: (_a: unknown, v: { deleted: string }) => text(`Deleted ${v.deleted}.`),
    },
    async execute(args: { id: string }) {
      await engine.remove(args.id)
      return { deleted: args.id }
    },
  })
  return [sources, list, save, test, runs, setEnabled, remove]
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * Partial update for the agent: start from the saved automation and overlay only the fields passed.
 * `source`, `target` and `limits` merge one level deep; changing `source.kind` replaces the source.
 */
export function mergeUpdate(engine: Pick<TriggersEngine, 'get'>, args: Record<string, unknown>): Record<string, unknown> {
  const id = args['id']
  if (typeof id !== 'string' || id === '') return args
  const prior = engine.get(id)
  if (prior === undefined) return args
  const base: Record<string, unknown> = {
    id, name: prior.name, description: prior.description, enabled: prior.enabled,
    source: prior.source, target: { ...prior.target }, prompt: prior.prompt, limits: prior.limits, maxEventChars: prior.maxEventChars,
  }
  const out: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(args)) {
    if (value === undefined) continue
    if ((key === 'source' || key === 'target' || key === 'limits') && isRecord(value) && isRecord(base[key])) {
      const prev = base[key] as Record<string, unknown>
      out[key] = key === 'source' && value['kind'] !== undefined && value['kind'] !== prev['kind'] ? value : { ...prev, ...value }
    } else out[key] = value
  }
  // sessionId is host-managed: never part of a save request.
  if (isRecord(out['target'])) { const { sessionId: _s, ...rest } = out['target']; void _s; out['target'] = rest }
  return out
}

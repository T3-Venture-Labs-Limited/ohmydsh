// Dialogs behind the ⋯ menu that the old gallery had inline: Spend, "Import agent images and videos", and the one-time "Import from Image Studio".
// Same host calls as workbench/gallery.tsx, agent-import.tsx and legacy-import.tsx (controlled by `open` instead of owning a trigger).
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import { Button, Modal, SegmentedControl } from '../../kit/index.js'
import { BASE, api } from '../workbench/api.js'
import { usd } from '../workbench/format.js'
import type { AgentMediaSummary, SpendRow } from '../workbench/types.js'
import { gt } from './i18n.js'

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : gt('unknownError'))

/* ---------------------------------- spend ---------------------------------- */

type Range = '7' | '30' | 'all'
export function SpendDialog({ open, onClose }: { open: boolean; onClose: () => void }): ReactElement | null {
  const [range, setRange] = useState<Range>('30')
  const [rows, setRows] = useState<SpendRow[] | undefined>()
  const [error, setError] = useState<string | undefined>()
  useEffect(() => {
    if (!open) return
    setRows(undefined)
    const since = range === 'all' ? 0 : Date.now() - Number(range) * 86_400_000
    api.spend(since).then((r) => { setRows(r.spend); setError(undefined) }, (e: unknown) => { setError(errorText(e)) })
  }, [open, range])
  const total = rows?.reduce((n, r) => n + r.usd, 0) ?? 0
  const count = rows?.reduce((n, r) => n + r.count, 0) ?? 0
  const perDay = useMemo(() => {
    const map = new Map<string, number>()
    for (const r of rows ?? []) map.set(r.day, (map.get(r.day) ?? 0) + r.usd)
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [rows])
  const perProvider = useMemo(() => {
    const map = new Map<string, { usd: number; count: number }>()
    for (const r of rows ?? []) { const cur = map.get(r.provider) ?? { usd: 0, count: 0 }; map.set(r.provider, { usd: cur.usd + r.usd, count: cur.count + r.count }) }
    return [...map.entries()].sort((a, b) => b[1].usd - a[1].usd)
  }, [rows])
  const max = Math.max(0.0001, ...perDay.map((d) => d[1]))
  return (
    <Modal open={open} onClose={onClose} title={gt('spendTitle')} closeLabel={gt('close')} description={gt('spendHint')} className="svgal-dialog svgal-dialog--wide">
      <div className="svgal-col">
        <SegmentedControl<Range> id="svgal-spend-range" label={gt('range')} value={range} onChange={setRange} options={[{ value: '7', label: gt('last7') }, { value: '30', label: gt('last30') }, { value: 'all', label: gt('allTime') }]} />
        {error !== undefined && <p className="svgal-error" role="alert">{error}</p>}
        {rows === undefined && error === undefined && <div className="svgal-skel-block" />}
        {rows !== undefined && rows.length === 0 && <p className="svgal-muted">{gt('noSpend')}</p>}
        {rows !== undefined && rows.length > 0 && (<>
          <div className="svgal-stats"><div><span className="svgal-muted">{gt('total')}</span><b>{usd(total)}</b></div><div><span className="svgal-muted">{gt('assetsN', { n: count })}</span><b>{count}</b></div></div>
          <div>
            <h3 className="svgal-h">{gt('perDay')}</h3>
            <div className="svgal-bars" role="img" aria-label={gt('perDay')}>{perDay.map(([day, value]) => <div key={day} title={`${day}: ${usd(value)}`} style={{ height: `${String(Math.max(4, (value / max) * 100))}%` }} />)}</div>
            <div className="svgal-bars-ends svgal-muted"><span>{perDay[0]?.[0]}</span><span>{perDay[perDay.length - 1]?.[0]}</span></div>
          </div>
          <div>
            <h3 className="svgal-h">{gt('perProvider')}</h3>
            {perProvider.map(([provider, v]) => <div key={provider} className="svgal-kvrow"><span>{provider}</span><span className="svgal-muted">{gt('assetsN', { n: v.count })} · <b>{usd(v.usd)}</b></span></div>)}
          </div>
        </>)}
      </div>
    </Modal>
  )
}

/* ---------------------------------- agent media ---------------------------------- */

export function AgentImportDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }): ReactElement | null {
  const [busy, setBusy] = useState(false)
  const [summary, setSummary] = useState<AgentMediaSummary | undefined>()
  const [last, setLast] = useState<AgentMediaSummary | null | undefined>()
  const [count, setCount] = useState<number | undefined>()
  const [error, setError] = useState<string | undefined>()

  useEffect(() => {
    if (!open) return
    setSummary(undefined)
    void api.agentMediaStatus().then((s) => { setLast(s.last); setCount(s.count); if (s.running) setBusy(true) }, () => { setLast(null) })
  }, [open])

  const run = async (): Promise<void> => {
    setBusy(true); setError(undefined)
    try { const r = await api.agentMediaBackfill(); setSummary(r.summary); setLast(r.summary); onDone() } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={() => { if (!busy) onClose() }} title={gt('importAgentTitle')} closeLabel={gt('close')} description={gt('importAgentHint')} className="svgal-dialog"
      footer={<><Button onClick={onClose} disabled={busy}>{gt('close')}</Button><Button variant="primary" onClick={() => { void run() }} disabled={busy}>{busy ? gt('importAgentBusy') : gt('importAgentRun')}</Button></>}>
      <div className="svgal-col">
        {count !== undefined && <p className="svgal-muted">{gt('assetsN', { n: count })}</p>}
        {busy && <div className="svgal-bar-ind" role="status" aria-label={gt('importAgentBusy')}><span /></div>}
        {error !== undefined && <p className="svgal-error" role="alert">{error}</p>}
        {summary !== undefined && (
          <div role="status" className="svgal-col">
            <b>{gt('importAgentDone')}</b>
            <dl className="svgal-kv">
              <dt>{gt('importedCount')}</dt><dd>{summary.imported}</dd>
              <dt>{gt('alreadyThere')}</dt><dd>{summary.alreadyThere}</dd>
              <dt>{gt('skipped')}</dt><dd>{summary.skipped}</dd>
              {summary.failed > 0 && <><dt>{gt('failed')}</dt><dd>{summary.failed}</dd></>}
              {summary.sessionsScanned !== undefined && <><dt>{gt('scannedChats')}</dt><dd>{summary.sessionsScanned}</dd></>}
              <dt>{gt('scannedFiles')}</dt><dd>{summary.filesScanned}</dd>
            </dl>
          </div>
        )}
        {summary === undefined && last !== undefined && last !== null && <p className="svgal-muted">{gt('lastRun')}: {new Date(last.at).toLocaleString()} · {gt('importedCount')} {last.imported}, {gt('alreadyThere')} {last.alreadyThere}, {gt('skipped')} {last.skipped}</p>}
      </div>
    </Modal>
  )
}

/* ---------------------------------- legacy Image Studio ---------------------------------- */

const OLD_DB = 'dsh_image_gen_db'
const CHUNK = 25
interface Totals { imported: number; skipped: number; missing: number; failed: number; promptsImported: number; vaultImported: number }
interface LegacyStatus { vaultFiles: number; importedItems: number }

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(BASE + path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const json = await response.json().catch(() => ({})) as T & { error?: string; message?: string }
  if (!response.ok) throw new Error(json.message ?? json.error ?? `Request failed (${String(response.status)})`)
  return json
}

/** Read every record of one store of the old dsh-image-gen database; [] when it does not exist (and never creates it). */
function readStore(name: string): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { resolve([]); return }
    const open = indexedDB.open(OLD_DB)
    let created = false
    open.onupgradeneeded = () => { created = true }
    open.onerror = () => { reject(open.error ?? new Error('Could not open the old gallery database')) }
    open.onsuccess = () => {
      const db = open.result
      if (created || !db.objectStoreNames.contains(name)) {
        db.close()
        if (created) indexedDB.deleteDatabase(OLD_DB)
        resolve([]); return
      }
      const request = db.transaction(name, 'readonly').objectStore(name).getAll()
      request.onsuccess = () => { db.close(); resolve(request.result as Record<string, unknown>[]) }
      request.onerror = () => { db.close(); reject(request.error ?? new Error('Could not read the old gallery')) }
    }
  })
}
const FIELDS = ['id', 'attachment', 'prompt', 'provider', 'model', 'createdAt', 'isFavorite', 'tags', 'workspacePath', 'sessionId', 'sourceAttachmentIds', 'original', 'seed', 'aspectRatio', 'imageSize', 'resolution', 'generationQuality', 'output'] as const
const pick = (record: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(FIELDS.filter((f) => record[f] !== undefined).map((f) => [f, record[f]]))

export function LegacyImportDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }): ReactElement | null {
  const [status, setStatus] = useState<LegacyStatus | undefined>()
  const [oldCount, setOldCount] = useState<number | undefined>()
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number; phase: string } | undefined>()
  const [totals, setTotals] = useState<Totals | undefined>()
  const [error, setError] = useState<string | undefined>()

  const refresh = useCallback(() => {
    void fetch(`${BASE}/import-legacy/status`, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : undefined)).then((s: LegacyStatus | undefined) => { setStatus(s) }, () => undefined)
    void readStore('gallery_history').then((rows) => { setOldCount(rows.length) }, () => { setOldCount(0) })
  }, [])
  useEffect(() => { if (open) refresh() }, [open, refresh])

  const run = async (): Promise<void> => {
    setBusy(true); setError(undefined)
    const sum: Totals = { imported: 0, skipped: 0, missing: 0, failed: 0, promptsImported: 0, vaultImported: 0 }
    try {
      const records = (await readStore('gallery_history')).map(pick).filter((r) => typeof r['id'] === 'string')
      const prompts = (await readStore('favorite_prompts')).filter((p) => typeof p['id'] === 'string' && typeof p['text'] === 'string').map((p) => ({ id: p['id'], text: p['text'], ...(typeof p['addedAt'] === 'number' ? { addedAt: p['addedAt'] } : {}) }))
      const total = records.length
      for (let i = 0; i < Math.max(1, Math.ceil(total / CHUNK)); i++) {
        const items = records.slice(i * CHUNK, (i + 1) * CHUNK)
        setProgress({ done: i * CHUNK, total, phase: gt('galleryRecords') })
        const result = await post<{ items: { status: 'imported' | 'skipped' | 'missing' | 'failed' }[]; prompts?: { imported: number } }>('/import-legacy', { items, ...(i === 0 && prompts.length > 0 ? { prompts } : {}) })
        for (const item of result.items) sum[item.status]++
        sum.promptsImported += result.prompts?.imported ?? 0
      }
      setProgress({ done: total, total, phase: gt('originalFiles') })
      for (let guard = 0; guard < 500; guard++) {
        const result = await post<{ imported: number; skipped: number; remaining: number }>('/import-legacy/vault', { limit: 100 })
        sum.vaultImported += result.imported
        if (result.remaining <= 0) break
      }
      setTotals(sum); onDone(); refresh()
    } catch (e) { setError(errorText(e)); setTotals(sum) } finally { setBusy(false); setProgress(undefined) }
  }

  const left = (status?.vaultFiles ?? 0) + Math.max(0, (oldCount ?? 0) - (status?.importedItems ?? 0))
  return (
    <Modal open={open} onClose={() => { if (!busy) onClose() }} title={gt('legacyTitle')} closeLabel={gt('close')} description={gt('legacyHint')} className="svgal-dialog"
      footer={<><Button onClick={onClose} disabled={busy}>{gt('close')}</Button><Button variant="primary" onClick={() => { void run() }} disabled={busy}>{busy ? gt('importing') : gt('legacyRun')}</Button></>}>
      <div className="svgal-col">
        <p className="svgal-muted">{oldCount === undefined ? gt('loading') : gt('legacyFound', { n: oldCount, left: Math.max(0, left) })}</p>
        {progress !== undefined && (<div className="svgal-col"><div className="svgal-bar-det"><span style={{ width: `${String(progress.total === 0 ? 0 : Math.round((progress.done / progress.total) * 100))}%` }} /></div><span className="svgal-muted">{progress.phase} · {progress.done}/{progress.total}</span></div>)}
        {error !== undefined && <p className="svgal-error" role="alert">{error}</p>}
        {totals !== undefined && <p role="status">{gt('legacySummary', { imported: totals.imported + totals.vaultImported, skipped: totals.skipped, missing: totals.missing })}{totals.failed > 0 ? ` · ${gt('failed')} ${String(totals.failed)}` : ''}</p>}
      </div>
    </Modal>
  )
}

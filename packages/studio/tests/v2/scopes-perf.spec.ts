/** Schema v3 migration and the scope backfill on a large v2 library: neither may hold the host thread for long. Never touches a real DSH home. */
import { mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MIGRATIONS, StudioDb } from '../../src/v2/assets/db.js'
import { SCOPE_BACKFILL_BATCH, runScopeBackfill } from '../../src/v2/scope-backfill.js'

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'studio-v3-perf-')) })
afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

const ASSETS = 5000
const SESSIONS = 400

function buildV2(path: string): void {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec(MIGRATIONS[0] as string); db.exec('PRAGMA user_version = 1')
  db.exec(MIGRATIONS[1] as string); db.exec('PRAGMA user_version = 2')
  const row = db.prepare('INSERT INTO assets(id,sha256,kind,ext,mime,bytes,created_at,source,session_id,workspace_path,prompt,favorite) VALUES(?,?,?,?,?,?,?,?,?,?,?,0)')
  db.exec('BEGIN')
  for (let i = 0; i < ASSETS; i++) {
    const n = String(i).padStart(6, '0')
    const session = i % 5 === 0 ? null : `sess-${String(i % SESSIONS)}`
    // every fourth asset is agent-captured (the migration attributes it from workspace_path), the rest wait for the backfill
    const agent = i % 4 === 0
    row.run(`A${n}`, n.repeat(11).slice(0, 64), 'image', 'png', 'image/png', 1000, 1_000_000 + i, agent ? 'agent' : 'generated', session, agent && session !== null ? `/home/u/p${String(i % 40)}` : null, `prompt number ${n}`)
  }
  db.exec('COMMIT')
  db.close()
}

describe('schema v3 on a 5,000-asset library', () => {
  it('migrates quickly, then backfills workspaces in small batches that give the event loop turns', async () => {
    const path = join(dir, 'big.db')
    buildV2(path)
    const t0 = performance.now()
    const db = new StudioDb(path)
    const migrateMs = performance.now() - t0
    const attributed = (db.db.prepare('SELECT count(*) AS n FROM assets WHERE workspace_root IS NOT NULL').get() as { n: number }).n
    expect(attributed).toBeGreaterThan(0)

    const waiting = db.sessionsWithoutWorkspace().length
    expect(waiting).toBeGreaterThan(SCOPE_BACKFILL_BATCH)
    const sessions = Array.from({ length: SESSIONS }, (_, i) => ({ id: `sess-${String(i)}`, cwd: `/home/u/w${String(i % 60)}` }))
    // a ticker proves the loop is never held for long: the longest gap between ticks is the longest block
    let last = performance.now(); let maxGap = 0
    const ticker = setInterval(() => { const now = performance.now(); maxGap = Math.max(maxGap, now - last); last = now }, 2)
    const t1 = performance.now()
    const summary = await runScopeBackfill({ db }, { list: async () => sessions } as never, { yieldMs: 1 })
    const backfillMs = performance.now() - t1
    clearInterval(ticker)

    const left = (db.db.prepare("SELECT count(*) AS n FROM assets WHERE session_id IS NOT NULL AND workspace_root IS NULL").get() as { n: number }).n
    expect(left).toBe(0)
    expect(summary.updated).toBeGreaterThan(0)
    console.info(`[perf] ${String(ASSETS)} assets: migration ${migrateMs.toFixed(0)} ms (${String(attributed)} attributed in SQL), backfill ${backfillMs.toFixed(0)} ms for ${String(waiting)} sessions in ${String(Math.ceil(waiting / SCOPE_BACKFILL_BATCH))} batches, longest event-loop gap ${maxGap.toFixed(0)} ms`)
    expect(migrateMs).toBeLessThan(1500)
    expect(maxGap).toBeLessThan(250)
    db.close()
  })
})

/** Schema v3 (`assets.workspace_root`): fresh database, upgrade of a real-shaped v2 database file, and re-running. Never touches a real DSH home. */
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MIGRATIONS, SCHEMA_VERSION, StudioDb } from '../../src/v2/assets/db.js'

let dir: string
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'studio-v3-')) })
afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

const columns = (db: DatabaseSync, table: string): string[] => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(c => c.name)
const indexes = (db: DatabaseSync): string[] => (db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all() as { name: string }[]).map(i => i.name)
const version = (db: DatabaseSync): number => (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version

/** A database exactly as a v2 build leaves it: migrations 1 and 2 only, with rows of every shape a user's library holds. */
function buildV2(path: string): void {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec(MIGRATIONS[0] as string); db.exec('PRAGMA user_version = 1')
  db.exec(MIGRATIONS[1] as string); db.exec('PRAGMA user_version = 2')
  const row = db.prepare(`INSERT INTO assets(id,sha256,kind,ext,mime,bytes,created_at,source,session_id,workspace_path,prompt,favorite,deleted_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,0,?)`)
  const tag = db.prepare('INSERT INTO tags(asset_id,tag) VALUES(?,?)')
  // agent capture: session cwd stored in workspace_path
  row.run('AGENT0001', 'a'.repeat(64), 'image', 'png', 'image/png', 10, 1000, 'agent', 'sess-a', '/home/u/proj-a/', 'fox', null)
  row.run('AGENT0002', 'b'.repeat(64), 'image', 'png', 'image/png', 10, 2000, 'agent', 'sess-b', '/home/u/proj-b', 'owl', null)
  row.run('AGENT0003', 'c'.repeat(64), 'image', 'png', 'image/png', 10, 3000, 'agent', null, 'relative/dir', 'odd', null)   // not absolute: left alone
  row.run('AGENT0004', 'd'.repeat(64), 'image', 'png', 'image/png', 10, 3500, 'agent', 'sess-a', '/home/u/proj-a', 'gone', 3600) // soft-deleted rows are migrated too
  // studio_make: session id, workspace_path is the SAVED FILE
  row.run('MAKE00001', 'e'.repeat(64), 'image', 'png', 'image/png', 10, 4000, 'generated', 'sess-a', '/home/u/proj-a/generated/kite.png', 'kite', null)
  row.run('MAKE00002', 'f'.repeat(64), 'image', 'png', 'image/png', 10, 5000, 'generated', 'sess-c', null, 'boat', null)
  // plain library rows
  row.run('GEN000001', '1'.repeat(64), 'image', 'png', 'image/png', 10, 6000, 'generated', null, null, 'sea', null)
  row.run('IMP000001', '2'.repeat(64), 'image', 'png', 'image/png', 10, 7000, 'import', null, null, null, null)
  // legacy import: workspace_path was the old gallery's workspace folder
  row.run('LEG000001', '3'.repeat(64), 'image', 'png', 'image/png', 10, 8000, 'generated', 'sess-l', '/home/u/proj-l', 'old', null); tag.run('LEG000001', 'legacy')
  row.run('LEG000002', '4'.repeat(64), 'image', 'png', 'image/png', 10, 9000, 'import', null, null, 'old2', null); tag.run('LEG000002', 'legacy')
  db.prepare(`INSERT INTO jobs(id,created_at,updated_at,state,op,model_id,provider,request_json,origin,session_id) VALUES('job_1',1,1,'succeeded','generate','openrouter:x','openrouter','{}','agent','sess-a')`).run()
  db.close()
}

const rows = (db: StudioDb) => Object.fromEntries((db.db.prepare('SELECT id, workspace_path AS wp, workspace_root AS wr FROM assets ORDER BY id').all() as { id: string; wp: string | null; wr: string | null }[]).map(r => [r.id, [r.wp, r.wr]]))

describe('schema v3', () => {
  it('a fresh database is at v3 with the column and its indexes', () => {
    expect(SCHEMA_VERSION).toBe(3)
    const db = new StudioDb(join(dir, 'fresh.db'))
    expect(version(db.db)).toBe(3)
    expect(columns(db.db, 'assets')).toContain('workspace_root')
    expect(indexes(db.db)).toEqual(expect.arrayContaining(['assets_workspace', 'assets_session', 'jobs_session']))
    db.close()
  })

  it('upgrades a v2 database file: keeps every row, moves agent cwds, copies legacy ones, leaves saved-file paths alone', () => {
    const original = join(dir, 'v2.db'); buildV2(original)
    // Work on a copy, the way a user's file would be opened after an update.
    const copy = join(dir, 'user.db'); copyFileSync(original, copy)
    const before = new DatabaseSync(copy); expect(version(before)).toBe(2); expect(columns(before, 'assets')).not.toContain('workspace_root'); before.close()

    const db = new StudioDb(copy)
    expect(version(db.db)).toBe(3)
    expect((db.db.prepare('SELECT COUNT(*) AS n FROM assets').get() as { n: number }).n).toBe(10)
    expect(rows(db)).toEqual({
      AGENT0001: [null, '/home/u/proj-a'], AGENT0002: [null, '/home/u/proj-b'], AGENT0003: ['relative/dir', null], AGENT0004: [null, '/home/u/proj-a'],
      MAKE00001: ['/home/u/proj-a/generated/kite.png', null], MAKE00002: [null, null],
      GEN000001: [null, null], IMP000001: [null, null],
      LEG000001: ['/home/u/proj-l', '/home/u/proj-l'], LEG000002: [null, null],
    })
    expect(db.getAsset('AGENT0001')).toMatchObject({ sessionId: 'sess-a', workspaceRoot: '/home/u/proj-a' })
    expect(db.getAsset('AGENT0001')!.workspacePath).toBeUndefined()
    expect(db.getAsset('MAKE00001')).toMatchObject({ workspacePath: '/home/u/proj-a/generated/kite.png' })
    expect(db.getAsset('MAKE00001')!.workspaceRoot).toBeUndefined()
    expect(db.getJob('job_1')?.sessionId).toBe('sess-a')
    // What still needs the host's session list: assets that know their session but not a workspace.
    expect(db.sessionsWithoutWorkspace()).toEqual(['sess-a', 'sess-c'])
    // Existing queries keep working on the migrated table (the FTS index is keyed by rowid, which the migration never touches).
    expect(db.queryAssets({ kind: 'image' }).total).toBe(9)
    db.close()
  })

  it('is idempotent: reopening, and re-running the v3 step on a v3 database, change nothing', () => {
    const path = join(dir, 'twice.db'); buildV2(path)
    const first = new StudioDb(path); const snapshot = rows(first); first.close()
    const second = new StudioDb(path)
    expect(version(second.db)).toBe(3); expect(rows(second)).toEqual(snapshot)
    // A crashed or doubled run: the step itself must tolerate an existing column and indexes.
    const step = MIGRATIONS[2] as (db: DatabaseSync) => void
    second.db.exec('BEGIN'); step(second.db); step(second.db); second.db.exec('COMMIT')
    expect(rows(second)).toEqual(snapshot)
    expect(columns(second.db, 'assets').filter(c => c === 'workspace_root')).toHaveLength(1)
    second.close()
  })

  it('a failed step rolls back and leaves the database at its old version', () => {
    const path = join(dir, 'broken.db'); buildV2(path)
    const raw = new DatabaseSync(path); raw.exec('DROP TABLE jobs'); raw.close()   // the v3 step creates an index on jobs: it must fail as a whole
    expect(() => new StudioDb(path)).toThrow()
    const check = new DatabaseSync(path)
    expect(version(check)).toBe(2); expect(columns(check, 'assets')).not.toContain('workspace_root')
    check.close()
  })
})

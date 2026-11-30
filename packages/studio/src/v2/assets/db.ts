/** SQLite persistence (node:sqlite): assets, lineage edges, tags, collections, prompts, jobs, FTS5, settings. */
import { DatabaseSync, type StatementSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { AssetEdge, AssetRecord, EdgeRole, JobRecord, JobState, MediaKind, OperationRequest } from '../contracts.js'

export const SCHEMA_VERSION = 3

/** A migration is SQL text or a function that runs inside the migration transaction (for steps that must look at the current shape first). */
type Migration = string | ((db: DatabaseSync) => void)

export const MIGRATIONS: readonly Migration[] = [
  `
  CREATE TABLE assets(
    id TEXT PRIMARY KEY, sha256 TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('image','video')),
    ext TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL,
    width INTEGER, height INTEGER, duration_ms INTEGER, fps REAL, has_audio INTEGER, codec TEXT, poster_sha TEXT,
    created_at INTEGER NOT NULL, source TEXT NOT NULL CHECK(source IN ('generated','import','render','derived')),
    job_id TEXT, op TEXT, provider TEXT, model_id TEXT, prompt TEXT, negative_prompt TEXT, params_json TEXT, seed INTEGER,
    cost_usd REAL, title TEXT, favorite INTEGER NOT NULL DEFAULT 0, rating INTEGER, deleted_at INTEGER,
    session_id TEXT, workspace_path TEXT, notes TEXT
  );
  CREATE INDEX assets_created ON assets(created_at DESC);
  CREATE INDEX assets_kind_created ON assets(kind, created_at DESC);
  CREATE INDEX assets_favorite ON assets(favorite) WHERE favorite = 1;
  CREATE INDEX assets_model ON assets(model_id);
  CREATE INDEX assets_sha ON assets(sha256);
  CREATE TABLE asset_edges(
    child_id TEXT NOT NULL, parent_id TEXT NOT NULL, role TEXT NOT NULL, ord INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(child_id, parent_id, role, ord)
  );
  CREATE INDEX edges_parent ON asset_edges(parent_id);
  CREATE TABLE tags(asset_id TEXT NOT NULL, tag TEXT NOT NULL, PRIMARY KEY(asset_id, tag));
  CREATE INDEX tags_tag ON tags(tag);
  CREATE TABLE collections(id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'manual', created_at INTEGER NOT NULL);
  CREATE TABLE collection_items(collection_id TEXT NOT NULL, asset_id TEXT NOT NULL, ord INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(collection_id, asset_id));
  CREATE TABLE prompts(id TEXT PRIMARY KEY, text TEXT NOT NULL, folder_id TEXT, created_at INTEGER NOT NULL);
  CREATE TABLE jobs(
    id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER, updated_at INTEGER NOT NULL,
    state TEXT NOT NULL, op TEXT NOT NULL, model_id TEXT NOT NULL, provider TEXT NOT NULL,
    request_json TEXT NOT NULL, remote_json TEXT, progress REAL, message TEXT, error_json TEXT, attempt INTEGER NOT NULL DEFAULT 0,
    asset_ids_json TEXT NOT NULL DEFAULT '[]', origin TEXT NOT NULL DEFAULT 'ui', session_id TEXT, agent_job_id TEXT,
    estimate_usd REAL, cost_usd REAL, cost_source TEXT
  );
  CREATE INDEX jobs_state ON jobs(state);
  CREATE INDEX jobs_updated ON jobs(updated_at DESC);
  CREATE TABLE settings_kv(key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE catalog_cache(key TEXT PRIMARY KEY, fetched_at INTEGER NOT NULL, payload TEXT NOT NULL);
  CREATE VIRTUAL TABLE assets_fts USING fts5(prompt, title, tags, notes, content='', contentless_delete=1, tokenize='unicode61 remove_diacritics 2');
  `,
  // v2: the `agent` source (media the gallery collected from agent tool results) and its origin; SQLite cannot alter a CHECK, so the table is rebuilt keeping rowids (the FTS index is keyed by rowid).
  `
  CREATE TABLE assets_v2(
    id TEXT PRIMARY KEY, sha256 TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('image','video')),
    ext TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL,
    width INTEGER, height INTEGER, duration_ms INTEGER, fps REAL, has_audio INTEGER, codec TEXT, poster_sha TEXT,
    created_at INTEGER NOT NULL, source TEXT NOT NULL CHECK(source IN ('generated','import','render','derived','agent')),
    job_id TEXT, op TEXT, provider TEXT, model_id TEXT, prompt TEXT, negative_prompt TEXT, params_json TEXT, seed INTEGER,
    cost_usd REAL, title TEXT, favorite INTEGER NOT NULL DEFAULT 0, rating INTEGER, deleted_at INTEGER,
    session_id TEXT, workspace_path TEXT, notes TEXT, origin_json TEXT
  );
  INSERT INTO assets_v2(rowid,id,sha256,kind,ext,mime,bytes,width,height,duration_ms,fps,has_audio,codec,poster_sha,created_at,source,job_id,op,provider,model_id,prompt,negative_prompt,params_json,seed,cost_usd,title,favorite,rating,deleted_at,session_id,workspace_path,notes) SELECT rowid,id,sha256,kind,ext,mime,bytes,width,height,duration_ms,fps,has_audio,codec,poster_sha,created_at,source,job_id,op,provider,model_id,prompt,negative_prompt,params_json,seed,cost_usd,title,favorite,rating,deleted_at,session_id,workspace_path,notes FROM assets;
  DROP TABLE assets;
  ALTER TABLE assets_v2 RENAME TO assets;
  CREATE INDEX assets_created ON assets(created_at DESC);
  CREATE INDEX assets_kind_created ON assets(kind, created_at DESC);
  CREATE INDEX assets_favorite ON assets(favorite) WHERE favorite = 1;
  CREATE INDEX assets_model ON assets(model_id);
  CREATE INDEX assets_sha ON assets(sha256);
  CREATE INDEX assets_source_created ON assets(source, created_at DESC);
  CREATE INDEX assets_session ON assets(session_id) WHERE session_id IS NOT NULL;
  `,
  // v3: `workspace_root` is the session's working directory at the time the asset was made (the "This workspace" filter); `workspace_path`
  // goes back to meaning what it says, the file the image was saved to. Cheap and local to SQLite: rows that only a live session lookup can
  // attribute are filled in later by the background scope backfill (scope-backfill.ts), never here, so the first start stays fast.
  migrateToV3,
]

function migrateToV3(db: DatabaseSync): void {
  const columns = db.prepare('PRAGMA table_info(assets)').all() as { name: string }[]
  if (!columns.some(c => c.name === 'workspace_root')) db.exec('ALTER TABLE assets ADD COLUMN workspace_root TEXT')
  db.exec(`
    CREATE INDEX IF NOT EXISTS assets_workspace ON assets(workspace_root, created_at DESC) WHERE workspace_root IS NOT NULL;
    CREATE INDEX IF NOT EXISTS jobs_session ON jobs(session_id, updated_at DESC) WHERE session_id IS NOT NULL;
  `)
  // Agent capture used to store the session's cwd in `workspace_path`: that is the workspace root, not a saved file.
  db.exec(`UPDATE assets SET workspace_root = rtrim(workspace_path, '/'), workspace_path = NULL
    WHERE workspace_root IS NULL AND source = 'agent' AND workspace_path IS NOT NULL AND substr(workspace_path, 1, 1) = '/' AND rtrim(workspace_path, '/') <> ''`)
  // Legacy gallery imports carried the workspace path of the old gallery, which was the workspace root as well (it stays in workspace_path too).
  db.exec(`UPDATE assets SET workspace_root = rtrim(workspace_path, '/')
    WHERE workspace_root IS NULL AND workspace_path IS NOT NULL AND substr(workspace_path, 1, 1) = '/' AND rtrim(workspace_path, '/') <> ''
      AND EXISTS(SELECT 1 FROM tags t WHERE t.asset_id = assets.id AND t.tag = 'legacy')`)
}

export interface AssetQuery {
  query?: string
  kind?: MediaKind
  favorite?: boolean
  tag?: string
  modelId?: string
  provider?: string
  since?: number
  until?: number
  parentOf?: string
  collection?: string
  /** Only assets of this source (e.g. `agent`). */
  source?: AssetRecord['source']
  /** Assets that came out of a chat: collected from an agent tool result, or made by a Studio tool call with a session. */
  fromChats?: boolean
  /** Only assets made in this session. */
  sessionId?: string
  /** Only assets made in this workspace (the session's cwd, normalised). */
  workspaceRoot?: string
  /** Only assets that belong to no session (imports, renders, legacy). */
  noSession?: boolean
  /** Leave out assets carrying ANY of these tags (the gallery's "helper" masks and grown canvases). */
  excludeTags?: readonly string[]
  /** `newest` (default) or `oldest` first. */
  sort?: 'newest' | 'oldest'
  /** Cursor: continue after this position in the sort order (`<createdAt>` or `<createdAt>:<id>`). */
  before?: { createdAt: number; id?: string }
  includeDeleted?: boolean
  limit?: number
  offset?: number
}

/** SQL for "carries none of these tags" (placeholders for `count` tags). */
const excludeClause = (idColumn: string, count: number): string => `NOT EXISTS(SELECT 1 FROM tags x WHERE x.asset_id=${idColumn} AND x.tag IN (${Array.from({ length: count }, () => '?').join(',')}))`

export class StudioDb {
  readonly db: DatabaseSync
  private readonly cache = new Map<string, StatementSync>()

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.db = new DatabaseSync(path)
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = OFF; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;')
    this.migrate()
  }

  close(): void { this.db.close() }

  private stmt(sql: string): StatementSync {
    let s = this.cache.get(sql)
    if (s === undefined) { s = this.db.prepare(sql); this.cache.set(sql, s) }
    return s
  }

  private migrate(): void {
    const row = this.db.prepare('PRAGMA user_version').get() as { user_version: number }
    for (let v = row.user_version; v < MIGRATIONS.length; v++) {
      this.db.exec('BEGIN')
      try {
        const step = MIGRATIONS[v]!
        if (typeof step === 'string') this.db.exec(step); else step(this.db)
        this.db.exec(`PRAGMA user_version = ${String(v + 1)}`)
        this.db.exec('COMMIT')
      } catch (error) { this.db.exec('ROLLBACK'); throw error }
    }
  }

  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try { const result = fn(); this.db.exec('COMMIT'); return result } catch (error) { this.db.exec('ROLLBACK'); throw error }
  }

  // ---------- assets ----------
  insertAsset(asset: AssetRecord, edges: readonly AssetEdge[] = []): void {
    this.transaction(() => {
      this.stmt(`INSERT INTO assets(id,sha256,kind,ext,mime,bytes,width,height,duration_ms,fps,has_audio,codec,poster_sha,created_at,source,job_id,op,provider,model_id,prompt,negative_prompt,params_json,seed,cost_usd,title,favorite,rating,deleted_at,session_id,workspace_path,notes,origin_json,workspace_root)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        asset.id, asset.sha256, asset.kind, asset.ext, asset.mime, asset.bytes,
        asset.width ?? null, asset.height ?? null, asset.durationMs ?? null, asset.fps ?? null, asset.hasAudio === undefined ? null : asset.hasAudio ? 1 : 0, asset.codec ?? null, asset.posterSha ?? null,
        asset.createdAt, asset.source, asset.jobId ?? null, asset.op ?? null, asset.provider ?? null, asset.modelId ?? null,
        asset.prompt ?? null, asset.negativePrompt ?? null, asset.params === undefined ? null : JSON.stringify(asset.params), asset.seed ?? null,
        asset.costUsd ?? null, asset.title ?? null, asset.favorite ? 1 : 0, asset.rating ?? null, asset.deletedAt ?? null,
        asset.sessionId ?? null, asset.workspacePath ?? null, asset.notes ?? null, asset.origin === undefined ? null : JSON.stringify(asset.origin), asset.workspaceRoot ?? null)
      for (const edge of edges) this.addEdge(edge)
      for (const tag of asset.tags) this.stmt('INSERT OR IGNORE INTO tags(asset_id,tag) VALUES(?,?)').run(asset.id, tag)
      this.reindex(asset.id)
    })
  }

  addEdge(edge: AssetEdge): void {
    this.stmt('INSERT OR IGNORE INTO asset_edges(child_id,parent_id,role,ord) VALUES(?,?,?,?)').run(edge.childId, edge.parentId, edge.role, edge.ord)
  }

  private reindex(id: string): void {
    const a = this.stmt('SELECT prompt,title,notes,deleted_at FROM assets WHERE id=?').get(id) as { prompt: string | null; title: string | null; notes: string | null; deleted_at: number | null } | undefined
    const rowid = this.stmt('SELECT rowid FROM assets WHERE id=?').get(id) as { rowid: number } | undefined
    if (a === undefined || rowid === undefined) return
    this.stmt('DELETE FROM assets_fts WHERE rowid=?').run(rowid.rowid)
    if (a.deleted_at !== null) return
    const tags = (this.stmt('SELECT tag FROM tags WHERE asset_id=?').all(id) as { tag: string }[]).map(t => t.tag).join(' ')
    this.stmt('INSERT INTO assets_fts(rowid,prompt,title,tags,notes) VALUES(?,?,?,?,?)').run(rowid.rowid, a.prompt ?? '', a.title ?? '', tags, a.notes ?? '')
  }

  getAsset(id: string): AssetRecord | undefined {
    const row = this.stmt('SELECT * FROM assets WHERE id=?').get(id) as Row | undefined
    return row === undefined ? undefined : this.toAsset(row)
  }

  findBySha(sha256: string): AssetRecord | undefined {
    const row = this.stmt('SELECT * FROM assets WHERE sha256=? AND deleted_at IS NULL ORDER BY created_at LIMIT 1').get(sha256) as Row | undefined
    return row === undefined ? undefined : this.toAsset(row)
  }

  updateAsset(id: string, patch: { title?: string | null; favorite?: boolean; rating?: number | null; notes?: string | null; workspacePath?: string | null; workspaceRoot?: string | null; posterSha?: string | null }): void {
    const sets: string[] = []; const values: (string | number | null)[] = []
    if (patch.title !== undefined) { sets.push('title=?'); values.push(patch.title) }
    if (patch.favorite !== undefined) { sets.push('favorite=?'); values.push(patch.favorite ? 1 : 0) }
    if (patch.rating !== undefined) { sets.push('rating=?'); values.push(patch.rating) }
    if (patch.notes !== undefined) { sets.push('notes=?'); values.push(patch.notes) }
    if (patch.workspacePath !== undefined) { sets.push('workspace_path=?'); values.push(patch.workspacePath) }
    if (patch.workspaceRoot !== undefined) { sets.push('workspace_root=?'); values.push(patch.workspaceRoot) }
    if (patch.posterSha !== undefined) { sets.push('poster_sha=?'); values.push(patch.posterSha) }
    if (sets.length === 0) return
    this.db.prepare(`UPDATE assets SET ${sets.join(',')} WHERE id=?`).run(...values, id)
    this.reindex(id)
  }

  setDeleted(id: string, deletedAt: number | null): void {
    this.stmt('UPDATE assets SET deleted_at=? WHERE id=?').run(deletedAt, id)
    this.reindex(id)
  }

  /** Hard-delete rows soft-deleted before `before`; returns the content hashes no remaining asset references. */
  purgeDeleted(before: number): string[] {
    return this.transaction(() => {
      const rows = this.stmt('SELECT id,sha256,poster_sha FROM assets WHERE deleted_at IS NOT NULL AND deleted_at < ?').all(before) as { id: string; sha256: string; poster_sha: string | null }[]
      const orphan = new Set<string>()
      for (const row of rows) {
        const rowid = this.stmt('SELECT rowid FROM assets WHERE id=?').get(row.id) as { rowid: number }
        this.stmt('DELETE FROM assets_fts WHERE rowid=?').run(rowid.rowid)
        this.stmt('DELETE FROM assets WHERE id=?').run(row.id)
        this.stmt('DELETE FROM tags WHERE asset_id=?').run(row.id)
        this.stmt('DELETE FROM asset_edges WHERE child_id=? OR parent_id=?').run(row.id, row.id)
        this.stmt('DELETE FROM collection_items WHERE asset_id=?').run(row.id)
        orphan.add(row.sha256); if (row.poster_sha !== null) orphan.add(row.poster_sha)
      }
      return [...orphan].filter(sha => (this.stmt('SELECT 1 FROM assets WHERE sha256=? OR poster_sha=? LIMIT 1').get(sha, sha)) === undefined)
    })
  }

  addTag(id: string, tag: string): void { this.stmt('INSERT OR IGNORE INTO tags(asset_id,tag) VALUES(?,?)').run(id, tag.trim().toLowerCase()); this.reindex(id) }
  removeTag(id: string, tag: string): void { this.stmt('DELETE FROM tags WHERE asset_id=? AND tag=?').run(id, tag.trim().toLowerCase()); this.reindex(id) }
  tagsOf(id: string): string[] { return (this.stmt('SELECT tag FROM tags WHERE asset_id=? ORDER BY tag').all(id) as { tag: string }[]).map(t => t.tag) }
  allTags(): { tag: string; count: number }[] { return this.stmt('SELECT tag, COUNT(*) AS count FROM tags GROUP BY tag ORDER BY count DESC, tag').all() as { tag: string; count: number }[] }

  parents(id: string): AssetEdge[] { return (this.stmt('SELECT child_id,parent_id,role,ord FROM asset_edges WHERE child_id=? ORDER BY role,ord').all(id) as unknown as EdgeRow[]).map(toEdge) }
  children(id: string): AssetEdge[] { return (this.stmt('SELECT child_id,parent_id,role,ord FROM asset_edges WHERE parent_id=? ORDER BY child_id').all(id) as unknown as EdgeRow[]).map(toEdge) }

  /** Whole lineage component reachable from an asset (ancestors and descendants), capped. */
  lineage(id: string, cap = 200): { nodes: AssetRecord[]; edges: AssetEdge[] } {
    const seen = new Set<string>([id]); const queue = [id]; const edges: AssetEdge[] = []
    while (queue.length > 0 && seen.size < cap) {
      const current = queue.shift()!
      for (const edge of [...this.parents(current), ...this.children(current)]) {
        if (!edges.some(e => e.childId === edge.childId && e.parentId === edge.parentId && e.role === edge.role && e.ord === edge.ord)) edges.push(edge)
        for (const next of [edge.childId, edge.parentId]) if (!seen.has(next)) { seen.add(next); queue.push(next) }
      }
    }
    const nodes = [...seen].map(x => this.getAsset(x)).filter((a): a is AssetRecord => a !== undefined)
    return { nodes, edges }
  }

  queryAssets(q: AssetQuery): { items: AssetRecord[]; total: number; nextBefore?: string } {
    const where: string[] = []; const args: (string | number)[] = []
    let from = 'assets a'
    if (q.query !== undefined && q.query.trim().length > 0) {
      from = 'assets a JOIN assets_fts f ON f.rowid = a.rowid'
      where.push('assets_fts MATCH ?'); args.push(ftsQuery(q.query))
    }
    if (q.includeDeleted !== true) where.push('a.deleted_at IS NULL')
    if (q.kind !== undefined) { where.push('a.kind=?'); args.push(q.kind) }
    if (q.favorite === true) where.push('a.favorite=1')
    if (q.source !== undefined) { where.push('a.source=?'); args.push(q.source) }
    if (q.fromChats === true) where.push("(a.source='agent' OR a.session_id IS NOT NULL)")
    if (q.tag !== undefined) { where.push('EXISTS(SELECT 1 FROM tags t WHERE t.asset_id=a.id AND t.tag=?)'); args.push(q.tag.toLowerCase()) }
    if (q.excludeTags !== undefined && q.excludeTags.length > 0) { where.push(excludeClause('a.id', q.excludeTags.length)); args.push(...q.excludeTags.map(t => t.toLowerCase())) }
    if (q.modelId !== undefined) { where.push('a.model_id=?'); args.push(q.modelId) }
    if (q.provider !== undefined) { where.push('a.provider=?'); args.push(q.provider) }
    if (q.sessionId !== undefined) { where.push('a.session_id=?'); args.push(q.sessionId) }
    if (q.workspaceRoot !== undefined) { where.push('a.workspace_root=?'); args.push(q.workspaceRoot) }
    if (q.noSession === true) where.push('a.session_id IS NULL')
    if (q.since !== undefined) { where.push('a.created_at>=?'); args.push(q.since) }
    if (q.until !== undefined) { where.push('a.created_at<?'); args.push(q.until) }
    if (q.collection !== undefined) { where.push('EXISTS(SELECT 1 FROM collection_items ci WHERE ci.asset_id=a.id AND ci.collection_id=?)'); args.push(q.collection) }
    if (q.parentOf !== undefined) { where.push('EXISTS(SELECT 1 FROM asset_edges e WHERE e.child_id=a.id AND e.parent_id=?)'); args.push(q.parentOf) }
    const clause = where.length === 0 ? '' : `WHERE ${where.join(' AND ')}`
    const total = (this.db.prepare(`SELECT COUNT(*) AS n FROM ${from} ${clause}`).get(...args) as { n: number }).n
    // The cursor only narrows the page, not the total: `total` stays "everything this filter matches".
    const oldest = q.sort === 'oldest'
    const page = [...where]; const pageArgs = [...args]
    if (q.before !== undefined) {
      const op = oldest ? '>' : '<'
      if (q.before.id === undefined) { page.push(`a.created_at${op}?`); pageArgs.push(q.before.createdAt) }
      else { page.push(`(a.created_at${op}? OR (a.created_at=? AND a.id${op}?))`); pageArgs.push(q.before.createdAt, q.before.createdAt, q.before.id) }
    }
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 500)
    const order = oldest ? 'a.created_at ASC, a.id ASC' : 'a.created_at DESC, a.id DESC'
    const rows = this.db.prepare(`SELECT a.* FROM ${from} ${page.length === 0 ? '' : `WHERE ${page.join(' AND ')}`} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...pageArgs, limit + 1, q.offset ?? 0) as unknown as Row[]
    // One extra row tells whether another page follows; the cursor is the last row of THIS page.
    const more = rows.length > limit
    const items = rows.slice(0, limit).map(row => this.toAsset(row))
    const last = items[items.length - 1]
    return { items, total, ...(more && last !== undefined ? { nextBefore: `${String(last.createdAt)}:${last.id}` } : {}) }
  }

  /** Spend per UTC day and provider over assets with a recorded cost. */
  spend(since = 0): { day: string; provider: string; usd: number; count: number }[] {
    return this.stmt(`SELECT strftime('%Y-%m-%d', created_at/1000, 'unixepoch') AS day, COALESCE(provider,'unknown') AS provider, ROUND(SUM(cost_usd),4) AS usd, COUNT(*) AS count
      FROM assets WHERE cost_usd IS NOT NULL AND created_at >= ? GROUP BY day, provider ORDER BY day DESC, provider`).all(since) as { day: string; provider: string; usd: number; count: number }[]
  }

  storageStats(): { count: number; bytes: number; images: number; videos: number } {
    const r = this.stmt(`SELECT COUNT(*) AS count, COALESCE(SUM(bytes),0) AS bytes, SUM(kind='image') AS images, SUM(kind='video') AS videos FROM assets WHERE deleted_at IS NULL`).get() as { count: number; bytes: number; images: number | null; videos: number | null }
    return { count: r.count, bytes: r.bytes, images: r.images ?? 0, videos: r.videos ?? 0 }
  }

  /** The galleries "scopes": sessions and workspaces that own assets, and how many assets belong to no session. Live assets only. */
  scopes(limit = 200, excludeTags: readonly string[] = []): { sessions: { id: string; workspaceRoot?: string; count: number; lastAt: number }[]; workspaces: { root: string; count: number; lastAt: number }[]; noSession: number } {
    const cap = Math.min(Math.max(limit, 1), 1000)
    const skip = excludeTags.length === 0 ? '' : ` AND ${excludeClause('a.id', excludeTags.length)}`
    const skipArgs = excludeTags.map(t => t.toLowerCase())
    const sessions = (this.stmt(`SELECT a.session_id AS id, COUNT(*) AS count, MAX(a.created_at) AS lastAt,
        (SELECT b.workspace_root FROM assets b WHERE b.session_id = a.session_id AND b.deleted_at IS NULL AND b.workspace_root IS NOT NULL ORDER BY b.created_at DESC LIMIT 1) AS workspaceRoot
      FROM assets a WHERE a.deleted_at IS NULL AND a.session_id IS NOT NULL${skip} GROUP BY a.session_id ORDER BY lastAt DESC, id LIMIT ?`).all(...skipArgs, cap) as { id: string; count: number; lastAt: number; workspaceRoot: string | null }[])
      .map(r => ({ id: r.id, count: r.count, lastAt: r.lastAt, ...(r.workspaceRoot === null ? {} : { workspaceRoot: r.workspaceRoot }) }))
    const workspaces = this.stmt(`SELECT a.workspace_root AS root, COUNT(*) AS count, MAX(a.created_at) AS lastAt FROM assets a
      WHERE a.deleted_at IS NULL AND a.workspace_root IS NOT NULL${skip} GROUP BY a.workspace_root ORDER BY lastAt DESC, root LIMIT ?`).all(...skipArgs, cap) as { root: string; count: number; lastAt: number }[]
    const noSession = (this.stmt(`SELECT COUNT(*) AS n FROM assets a WHERE a.deleted_at IS NULL AND a.session_id IS NULL${skip}`).get(...skipArgs) as { n: number }).n
    return { sessions, workspaces, noSession }
  }

  /** Session ids that have assets without a workspace yet (input of the background scope backfill). */
  sessionsWithoutWorkspace(limit = 5000): string[] {
    return (this.stmt('SELECT DISTINCT session_id AS id FROM assets WHERE session_id IS NOT NULL AND workspace_root IS NULL ORDER BY id LIMIT ?').all(limit) as { id: string }[]).map(r => r.id)
  }
  /** Give every asset of a session that has no workspace yet this root. Returns how many rows changed. */
  setSessionWorkspace(sessionId: string, root: string): number {
    return Number(this.stmt('UPDATE assets SET workspace_root=? WHERE session_id=? AND workspace_root IS NULL').run(root, sessionId).changes)
  }

  // ---------- collections ----------
  createCollection(id: string, name: string, now: number): void { this.stmt('INSERT INTO collections(id,name,kind,created_at) VALUES(?,?,?,?)').run(id, name, 'manual', now) }
  listCollections(): { id: string; name: string; count: number }[] {
    return this.stmt('SELECT c.id, c.name, (SELECT COUNT(*) FROM collection_items i WHERE i.collection_id=c.id) AS count FROM collections c ORDER BY c.created_at').all() as { id: string; name: string; count: number }[]
  }
  addToCollection(collectionId: string, assetId: string): void {
    const ord = (this.stmt('SELECT COALESCE(MAX(ord),0)+1 AS n FROM collection_items WHERE collection_id=?').get(collectionId) as { n: number }).n
    this.stmt('INSERT OR IGNORE INTO collection_items(collection_id,asset_id,ord) VALUES(?,?,?)').run(collectionId, assetId, ord)
  }
  removeFromCollection(collectionId: string, assetId: string): void { this.stmt('DELETE FROM collection_items WHERE collection_id=? AND asset_id=?').run(collectionId, assetId) }
  collectionsOf(assetId: string): string[] { return (this.stmt('SELECT collection_id FROM collection_items WHERE asset_id=? ORDER BY collection_id').all(assetId) as { collection_id: string }[]).map(r => r.collection_id) }
  collectionAssets(collectionId: string): AssetRecord[] {
    return (this.stmt('SELECT a.* FROM assets a JOIN collection_items i ON i.asset_id=a.id WHERE i.collection_id=? AND a.deleted_at IS NULL ORDER BY i.ord').all(collectionId) as unknown as Row[]).map(r => this.toAsset(r))
  }

  // ---------- prompts / settings / catalog cache ----------
  savePrompt(id: string, text: string, folderId: string | null, now: number): void { this.stmt('INSERT INTO prompts(id,text,folder_id,created_at) VALUES(?,?,?,?)').run(id, text, folderId, now) }
  listPrompts(): { id: string; text: string; folderId: string | null; createdAt: number }[] {
    return (this.stmt('SELECT id,text,folder_id,created_at FROM prompts ORDER BY created_at DESC').all() as { id: string; text: string; folder_id: string | null; created_at: number }[]).map(p => ({ id: p.id, text: p.text, folderId: p.folder_id, createdAt: p.created_at }))
  }
  /** Number of settings keys with this prefix (the legacy import map). */
  countSettings(prefix: string): number { return (this.stmt("SELECT COUNT(*) n FROM settings_kv WHERE key LIKE ? ESCAPE '\\'").get(prefix.replace(/[\\%_]/g, m => `\\${m}`) + '%') as { n: number }).n }
  deletePrompt(id: string): void { this.stmt('DELETE FROM prompts WHERE id=?').run(id) }
  getSetting(key: string): string | undefined { return (this.stmt('SELECT value FROM settings_kv WHERE key=?').get(key) as { value: string } | undefined)?.value }
  setSetting(key: string, value: string): void { this.stmt('INSERT INTO settings_kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value) }
  getCache(key: string): { fetchedAt: number; payload: string } | undefined {
    const r = this.stmt('SELECT fetched_at,payload FROM catalog_cache WHERE key=?').get(key) as { fetched_at: number; payload: string } | undefined
    return r === undefined ? undefined : { fetchedAt: r.fetched_at, payload: r.payload }
  }
  putCache(key: string, payload: string, now: number): void { this.stmt('INSERT INTO catalog_cache(key,fetched_at,payload) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET fetched_at=excluded.fetched_at,payload=excluded.payload').run(key, now, payload) }

  // ---------- jobs ----------
  insertJob(job: JobRecord): void {
    this.stmt(`INSERT INTO jobs(id,created_at,started_at,finished_at,updated_at,state,op,model_id,provider,request_json,remote_json,progress,message,error_json,attempt,asset_ids_json,origin,session_id,agent_job_id,estimate_usd,cost_usd,cost_source)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...jobParams(job))
  }
  saveJob(job: JobRecord): void {
    this.stmt(`UPDATE jobs SET started_at=?,finished_at=?,updated_at=?,state=?,remote_json=?,progress=?,message=?,error_json=?,attempt=?,asset_ids_json=?,agent_job_id=?,estimate_usd=?,cost_usd=?,cost_source=? WHERE id=?`).run(
      job.startedAt ?? null, job.finishedAt ?? null, job.updatedAt, job.state, job.remote === undefined ? null : JSON.stringify(job.remote), job.progress ?? null, job.message ?? null,
      job.error === undefined ? null : JSON.stringify(job.error), job.attempt, JSON.stringify(job.assetIds), job.agentJobId ?? null, job.estimateUsd ?? null, job.costUsd ?? null, job.costSource ?? null, job.id)
  }
  getJob(id: string): JobRecord | undefined { const r = this.stmt('SELECT * FROM jobs WHERE id=?').get(id) as JobRow | undefined; return r === undefined ? undefined : toJob(r) }
  listJobs(options: { states?: readonly JobState[]; since?: number; limit?: number; sessionId?: string } = {}): JobRecord[] {
    const where: string[] = []; const args: (string | number)[] = []
    if (options.states !== undefined && options.states.length > 0) { where.push(`state IN (${options.states.map(() => '?').join(',')})`); args.push(...options.states) }
    if (options.since !== undefined) { where.push('updated_at > ?'); args.push(options.since) }
    if (options.sessionId !== undefined) { where.push('session_id = ?'); args.push(options.sessionId) }
    const clause = where.length === 0 ? '' : `WHERE ${where.join(' AND ')}`
    return (this.db.prepare(`SELECT * FROM jobs ${clause} ORDER BY updated_at DESC LIMIT ?`).all(...args, Math.min(options.limit ?? 100, 500)) as unknown as JobRow[]).map(toJob)
  }

  private toAsset(row: Row): AssetRecord {
    const asset: AssetRecord = {
      id: row.id, sha256: row.sha256, kind: row.kind, ext: row.ext, mime: row.mime, bytes: row.bytes, createdAt: row.created_at, source: row.source,
      favorite: row.favorite === 1, tags: this.tagsOf(row.id),
    }
    const opt = asset as unknown as Record<string, unknown>
    if (row.width !== null) opt.width = row.width
    if (row.height !== null) opt.height = row.height
    if (row.duration_ms !== null) opt.durationMs = row.duration_ms
    if (row.fps !== null) opt.fps = row.fps
    if (row.has_audio !== null) opt.hasAudio = row.has_audio === 1
    if (row.codec !== null) opt.codec = row.codec
    if (row.poster_sha !== null) opt.posterSha = row.poster_sha
    if (row.job_id !== null) opt.jobId = row.job_id
    if (row.op !== null) opt.op = row.op
    if (row.provider !== null) opt.provider = row.provider
    if (row.model_id !== null) opt.modelId = row.model_id
    if (row.prompt !== null) opt.prompt = row.prompt
    if (row.negative_prompt !== null) opt.negativePrompt = row.negative_prompt
    if (row.params_json !== null) opt.params = JSON.parse(row.params_json)
    if (row.seed !== null) opt.seed = row.seed
    if (row.cost_usd !== null) opt.costUsd = row.cost_usd
    if (row.title !== null) opt.title = row.title
    if (row.rating !== null) opt.rating = row.rating
    if (row.deleted_at !== null) opt.deletedAt = row.deleted_at
    if (row.session_id !== null) opt.sessionId = row.session_id
    if (row.workspace_path !== null) opt.workspacePath = row.workspace_path
    if (row.workspace_root !== null) opt.workspaceRoot = row.workspace_root
    if (row.notes !== null) opt.notes = row.notes
    if (row.origin_json !== null) { try { opt.origin = JSON.parse(row.origin_json) } catch { /* unreadable origin: show the asset without it */ } }
    return asset
  }
}

interface Row {
  id: string; sha256: string; kind: MediaKind; ext: string; mime: string; bytes: number; width: number | null; height: number | null; duration_ms: number | null
  fps: number | null; has_audio: number | null; codec: string | null; poster_sha: string | null; created_at: number; source: AssetRecord['source']
  job_id: string | null; op: string | null; provider: string | null; model_id: string | null; prompt: string | null; negative_prompt: string | null
  params_json: string | null; seed: number | null; cost_usd: number | null; title: string | null; favorite: number; rating: number | null; deleted_at: number | null
  session_id: string | null; workspace_path: string | null; notes: string | null; origin_json: string | null; workspace_root: string | null
}
interface EdgeRow { child_id: string; parent_id: string; role: EdgeRole; ord: number }
const toEdge = (r: EdgeRow): AssetEdge => ({ childId: r.child_id, parentId: r.parent_id, role: r.role, ord: r.ord })

interface JobRow {
  id: string; created_at: number; started_at: number | null; finished_at: number | null; updated_at: number; state: JobState; op: JobRecord['op']; model_id: string; provider: JobRecord['provider']
  request_json: string; remote_json: string | null; progress: number | null; message: string | null; error_json: string | null; attempt: number; asset_ids_json: string
  origin: JobRecord['origin']; session_id: string | null; agent_job_id: string | null; estimate_usd: number | null; cost_usd: number | null; cost_source: JobRecord['costSource'] | null
}
function jobParams(j: JobRecord): (string | number | null)[] {
  return [j.id, j.createdAt, j.startedAt ?? null, j.finishedAt ?? null, j.updatedAt, j.state, j.op, j.modelId, j.provider, JSON.stringify(j.request),
    j.remote === undefined ? null : JSON.stringify(j.remote), j.progress ?? null, j.message ?? null, j.error === undefined ? null : JSON.stringify(j.error), j.attempt,
    JSON.stringify(j.assetIds), j.origin, j.sessionId ?? null, j.agentJobId ?? null, j.estimateUsd ?? null, j.costUsd ?? null, j.costSource ?? null]
}
function toJob(r: JobRow): JobRecord {
  const job: JobRecord = { id: r.id, createdAt: r.created_at, updatedAt: r.updated_at, state: r.state, op: r.op, modelId: r.model_id, provider: r.provider,
    request: JSON.parse(r.request_json) as OperationRequest, attempt: r.attempt, assetIds: JSON.parse(r.asset_ids_json) as string[], origin: r.origin }
  const o = job as unknown as Record<string, unknown>
  if (r.started_at !== null) o.startedAt = r.started_at
  if (r.finished_at !== null) o.finishedAt = r.finished_at
  if (r.remote_json !== null) o.remote = JSON.parse(r.remote_json)
  if (r.progress !== null) o.progress = r.progress
  if (r.message !== null) o.message = r.message
  if (r.error_json !== null) o.error = JSON.parse(r.error_json)
  if (r.session_id !== null) o.sessionId = r.session_id
  if (r.agent_job_id !== null) o.agentJobId = r.agent_job_id
  if (r.estimate_usd !== null) o.estimateUsd = r.estimate_usd
  if (r.cost_usd !== null) o.costUsd = r.cost_usd
  if (r.cost_source !== null) o.costSource = r.cost_source
  return job
}

/** Build a safe FTS5 MATCH expression from user text: prefix terms ANDed, no operators. */
export function ftsQuery(text: string): string {
  const terms = text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(t => t.length > 0).slice(0, 12)
  return terms.length === 0 ? '""' : terms.map(t => `"${t}"*`).join(' ')
}

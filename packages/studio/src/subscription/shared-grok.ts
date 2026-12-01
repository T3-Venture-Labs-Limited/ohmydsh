/**
 * Shared Grok login: use the Grok account the Subscriptions plugin already
 * holds instead of a second, private login.
 *
 * Why: xAI refresh tokens rotate. Every refresh returns a new refresh token
 * and kills the old one. Two programs that each keep their own copy of the
 * same login (same OAuth client id) therefore break each other as soon as one
 * of them refreshes. The Subscriptions plugin (dsh-plugin-subscriptions)
 * stores its Grok login in `<DSH_HOME>/plugins/subscriptions/auth.json` and is
 * built for several writers: it re-reads the file on every use, takes a newer
 * stored token instead of refreshing, and recovers from `invalid_grant` when
 * the stored refresh token moved on. This module speaks the same protocol so
 * Studio and the plugin can share one login safely:
 *
 * - The file is re-read before every use and right before every write; the
 *   Studio side never caches a refresh token.
 * - A stored access token that is still fresh wins over refreshing.
 * - We only refresh when the access token has under a minute left. The
 *   plugin preempts at two minutes, so it normally refreshes first.
 * - A refreshed token pair is written back only when the stored refresh token
 *   is still the one we refreshed with; otherwise another writer won and its
 *   session is used.
 * - On `invalid_grant` the file is re-read: a changed refresh token means
 *   another writer refreshed in between (use theirs); an unchanged one means
 *   the login is really gone.
 * - Writes are atomic (tmp file + rename, mode 0600) and keep every other key
 *   of the file (other providers, other accounts, unknown fields) as it was.
 *
 * Nothing here touches the Studio's own credential blob. A malformed or
 * missing file means "no shared login" and is never overwritten.
 */
import { randomBytes } from 'node:crypto'
import { chmod, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { SubscriptionBlob } from './blob.js'
import { emailFromToken, formTokenRequest } from './oauth.js'
import { GROK_CLIENT_ID, GROK_TOKEN_URL } from './vendors/grok.js'
import { resolveDshHome } from '../vault-store.js'

/** Refresh only when the access token has less than this left. */
export const SHARED_PREEMPT_MS = 60_000

/** Message for a login that is really gone (refresh token revoked). */
export const SHARED_EXPIRED_MESSAGE = 'Grok login expired or was revoked: sign in again in Settings > Subscriptions'

export interface SharedGrokOptions {
  /** DSH home; defaults to DSH_HOME or ~/.dsh like the rest of Studio. */
  home?: string
  /** Fetch used for the token endpoint (tests); defaults to the global fetch at call time. */
  fetch?: typeof fetch
  /** Clock (tests). */
  now?: () => number
}

/** What the Subscriptions file holds for one Grok account. */
interface StoredAccount {
  key: string
  accessToken: string
  refreshToken: string
  expiresAt: number
  tokenEndpoint: string
  account: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** Only ever send a refresh token to an xAI host over https. */
function safeTokenEndpoint(value: string): string {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && (url.hostname === 'x.ai' || url.hostname.endsWith('.x.ai'))) return url.toString()
  } catch { /* fall through */ }
  return GROK_TOKEN_URL
}

/** Pick the default Grok account (fallback: the only one) out of a parsed store. */
function pickAccount(store: unknown): StoredAccount | undefined {
  if (!isRecord(store) || !isRecord(store.grok) || !isRecord(store.grok.accounts)) return undefined
  const accounts = store.grok.accounts
  const keys = Object.keys(accounts)
  const preferred = str(store.grok.default)
  const key = preferred.length > 0 && isRecord(accounts[preferred]) ? preferred : keys.length === 1 ? keys[0]! : undefined
  if (key === undefined) return undefined
  const row = accounts[key]
  if (!isRecord(row)) return undefined
  const accessToken = str(row.accessToken)
  const refreshToken = str(row.refreshToken)
  if (accessToken.length === 0 && refreshToken.length === 0) return undefined
  return {
    key,
    accessToken,
    refreshToken,
    expiresAt: Number(row.expiresAt) || 0,
    tokenEndpoint: safeTokenEndpoint(str(row.tokenEndpoint)),
    account: str(row.account),
  }
}

function blobOf(account: StoredAccount): SubscriptionBlob {
  const email = account.account.includes('@') ? account.account : emailFromToken(account.accessToken)
  return {
    accessToken: account.accessToken,
    refreshToken: account.refreshToken,
    expiresAt: account.expiresAt,
    label: 'Grok',
    email: email.length > 0 ? email : account.account.length > 0 ? account.account : 'Grok account',
    accountId: '',
  }
}

/** Handle to the Subscriptions plugin's Grok login; stateless apart from the in-flight refresh. */
export class SharedGrok {
  private inflight: Promise<SubscriptionBlob> | undefined

  constructor(private readonly options: SharedGrokOptions = {}) {}

  /** Where the Subscriptions plugin keeps its logins. */
  get path(): string {
    return join(resolveDshHome(this.options.home), 'plugins', 'subscriptions', 'auth.json')
  }

  private now(): number {
    return (this.options.now ?? Date.now)()
  }

  private fresh(account: StoredAccount): boolean {
    return account.accessToken.length > 0 && (account.expiresAt === 0 || account.expiresAt - SHARED_PREEMPT_MS > this.now())
  }

  /** Read and parse the store; a missing or malformed file reads as "nothing" and is never touched. */
  private async readStore(): Promise<unknown> {
    try {
      return JSON.parse(await readFile(this.path, 'utf8')) as unknown
    } catch {
      return undefined
    }
  }

  private async readAccount(): Promise<StoredAccount | undefined> {
    return pickAccount(await this.readStore())
  }

  /** The shared account for status badges: no refresh, never throws. */
  async peek(): Promise<SubscriptionBlob | undefined> {
    const account = await this.readAccount()
    return account === undefined ? undefined : blobOf(account)
  }

  /**
   * A usable shared session, or undefined when the Subscriptions plugin has no
   * Grok login. Refreshes (cooperatively) only when the token is nearly out.
   */
  async sharedGrokSession(): Promise<SubscriptionBlob | undefined> {
    const account = await this.readAccount()
    if (account === undefined) return undefined
    if (this.fresh(account) || account.refreshToken.length === 0) return blobOf(account)
    return await this.refreshShared()
  }

  /** Refresh the shared login with the cooperative protocol; one refresh at a time per process. */
  refreshShared(): Promise<SubscriptionBlob> {
    if (this.inflight !== undefined) return this.inflight
    const run = this.doRefresh().finally(() => { if (this.inflight === run) this.inflight = undefined })
    this.inflight = run
    return run
  }

  private async doRefresh(): Promise<SubscriptionBlob> {
    // Re-read first: another writer may have refreshed since the caller looked.
    const before = await this.readAccount()
    if (before === undefined) throw new Error(SHARED_EXPIRED_MESSAGE)
    if (this.fresh(before)) return blobOf(before)
    if (before.refreshToken.length === 0) throw new Error(SHARED_EXPIRED_MESSAGE)

    let json: Record<string, unknown>
    try {
      json = await formTokenRequest(before.tokenEndpoint, {
        grant_type: 'refresh_token',
        client_id: GROK_CLIENT_ID,
        refresh_token: before.refreshToken,
      }, this.options.fetch ?? ((input, init) => fetch(input, init)))
    } catch (error) {
      if (!/invalid_grant/.test(error instanceof Error ? error.message : String(error))) throw error
      // The refresh token we used is dead. If the stored one moved on, another
      // writer refreshed meanwhile: use its session.
      const stored = await this.readAccount()
      if (stored !== undefined && stored.refreshToken !== before.refreshToken) return blobOf(stored)
      throw new Error(SHARED_EXPIRED_MESSAGE)
    }

    const accessToken = str(json.access_token)
    if (accessToken.length === 0) throw new Error('Grok token endpoint returned no access token')
    const expiresIn = Number(json.expires_in)
    if (!(expiresIn > 0)) throw new Error('Grok token endpoint returned no usable expiry')
    const refreshToken = str(json.refresh_token) || before.refreshToken
    const next: StoredAccount = { ...before, accessToken, refreshToken, expiresAt: this.now() + expiresIn * 1000 }
    const scope = str(json.scope)

    // Re-read right before writing: only write when nobody else refreshed.
    const raw = await this.readStore()
    const latest = pickAccount(raw)
    if (latest === undefined || latest.key !== before.key) return blobOf(next)
    if (latest.refreshToken !== before.refreshToken) return blobOf(latest)
    const grok = (raw as Record<string, Record<string, Record<string, Record<string, unknown>>>>).grok!.accounts![before.key]!
    grok.accessToken = accessToken
    grok.refreshToken = refreshToken
    grok.expiresAt = next.expiresAt
    if (scope.length > 0) grok.scopes = scope
    await this.writeStore(raw)
    return blobOf(next)
  }

  /** Atomic write: tmp file next to the store, mode 0600, then rename. */
  private async writeStore(store: unknown): Promise<void> {
    const tmp = `${this.path}.${String(process.pid)}.${randomBytes(4).toString('hex')}.tmp`
    try {
      await writeFile(tmp, JSON.stringify(store, null, 2), { mode: 0o600 })
      await chmod(tmp, 0o600)
      await rename(tmp, this.path)
    } catch (error) {
      await rm(tmp, { force: true }).catch(() => undefined)
      throw error
    }
  }
}

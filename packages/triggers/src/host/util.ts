/** Small host helpers shared by the trigger modules. */
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

export const newId = (prefix: string): string => `${prefix}_${randomBytes(6).toString('hex')}${Date.now().toString(36).slice(-4)}`

export const dshHome = (): string => process.env['DSH_HOME'] ?? join(homedir(), '.dsh')

/** `~` / `~/x` -> absolute; relative paths are refused by the caller (returns undefined). */
export function expandHome(path: string): string | undefined {
  const trimmed = path.trim()
  if (trimmed === '') return undefined
  const expanded = trimmed === '~' ? homedir() : trimmed.startsWith('~/') ? join(homedir(), trimmed.slice(2)) : trimmed
  return isAbsolute(expanded) ? resolve(expanded) : undefined
}

/** Glob on a file NAME: `*`, `?`, `[abc]`, `{a,b}`. Everything else is literal. */
export function globToRegExp(glob: string): RegExp {
  let out = ''
  let depth = 0
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i] as string
    if (c === '*') out += '[^/]*'
    else if (c === '?') out += '[^/]'
    else if (c === '{') { depth++; out += '(?:' }
    else if (c === '}' && depth > 0) { depth--; out += ')' }
    else if (c === ',' && depth > 0) out += '|'
    else if (c === '[') {
      const end = glob.indexOf(']', i + 1)
      if (end === -1) out += '\\['
      else { const body = glob.slice(i + 1, end).replace(/\\/g, '\\\\'); out += `[${body.startsWith('!') ? `^${body.slice(1)}` : body}]`; i = end }
    } else out += c.replace(/[.+^$()|\\/\]]/g, '\\$&')
  }
  while (depth-- > 0) out += ')'
  return new RegExp(`^${out}$`)
}

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** First header value (node lowercases names). */
export function header(headers: Record<string, string | string[] | undefined>, name: string): string | undefined {
  const v = headers[name.toLowerCase()]
  return Array.isArray(v) ? v[0] : v
}

/**
 * Best-effort desktop notification (Linux `notify-send`, macOS `osascript`). Never throws; silently a no-op on a
 * headless host or when the command is missing. Used to surface failed trigger runs, which otherwise only show in the log.
 */
export function desktopNotify(log: { warn(m: string): void }): (title: string, body: string) => void {
  let broken = false
  return (title, body) => {
    if (broken) return
    const t = title.slice(0, 120); const b = body.slice(0, 400)
    const [cmd, args] = process.platform === 'darwin'
      ? ['osascript', ['-e', `display notification ${JSON.stringify(b)} with title ${JSON.stringify(t)}`]] as const
      : process.platform === 'linux' ? ['notify-send', ['--app-name=DSH Triggers', '--', t, b]] as const : [undefined, []] as const
    if (cmd === undefined) return
    try {
      const child = spawn(cmd, [...args], { stdio: 'ignore', detached: false })
      child.on('error', () => { broken = true })
      child.unref()
    } catch (error) { broken = true; log.warn(`triggers: desktop notification unavailable: ${errorText(error)}`) }
  }
}

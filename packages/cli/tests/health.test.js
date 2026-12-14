import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { composeCheck, describeCompose, dshProfileOf, dumpedBundles, isProfileRunning, parseProblems, parseUnapplied } from '../src/health.js'

const DUMP = `# == @deepseek-ai/dsh-base
- id: llm
# == @t3labs/ohmydsh-studio, patched by /x/profiles/omd/cordis.patch.yml
- id: studio
  name: '@t3labs/ohmydsh-studio'
# == @t3labs/ohmydsh-pwa
- id: dsh-pwa
`

test('unapplied rows are detected from dsh warnings', () => {
  const err = 'dsh: [/p/cordis.patch.yml] patch: entry "ghost" not found\ndsh: [/p/cordis.patch.yml] patch: entry "other" not found\n'
  assert.deepEqual(parseUnapplied(err), ['ghost', 'other'])
  assert.deepEqual(parseUnapplied(''), [])
  assert.deepEqual(parseProblems(err), [])
  assert.deepEqual(parseProblems('Error: something invalid happened\n'), ['Error: something invalid happened'])
})

test('bundle headers are read with their "patched by" suffix stripped', () => {
  assert.deepEqual([...dumpedBundles(DUMP)].sort(), ['@deepseek-ai/dsh-base', '@t3labs/ohmydsh-pwa', '@t3labs/ohmydsh-studio'])
})

const ctxWith = (r) => ({ env: {}, run: () => r })

test('composeCheck: clean, then unapplied row, missing plugin, missing managed row', () => {
  const ok = composeCheck(ctxWith({ status: 0, stdout: DUMP, stderr: '' }), { profile: 'p', plugins: ['@t3labs/ohmydsh-studio', '@t3labs/ohmydsh-pwa'], managedYaml: '- id: studio\n  name: \'@t3labs/ohmydsh-studio\'\n- id: dsh-pwa\n  name: \'@t3labs/ohmydsh-pwa\'\n' })
  assert.equal(ok.ok, true)
  const bad = composeCheck(ctxWith({ status: 0, stdout: DUMP, stderr: 'patch: entry "ghost" not found\n' }), { profile: 'p', plugins: ['@t3labs/ohmydsh-studio', 'dsh-missing'], managedYaml: '- id: nope\n  name: x\n' })
  assert.equal(bad.ok, false)
  assert.deepEqual(bad.unapplied, ['ghost'])
  assert.deepEqual(bad.missingBundles, ['dsh-missing'])
  assert.deepEqual(bad.missingRows, ['nope'])
  assert.equal(describeCompose(bad).length, 3)
})

test('composeCheck: a failing dsh is a failure, not a pass', () => {
  const r = composeCheck(ctxWith({ status: 1, stdout: '', stderr: 'boom\n' }), { profile: 'p', plugins: [] })
  assert.equal(r.ok, false)
  assert.match(r.errors[0], /exited 1/)
  const missing = composeCheck(ctxWith({ status: null, stdout: '', stderr: '', error: new Error('ENOENT') }), { profile: 'p', plugins: [] })
  assert.match(missing.errors[0], /could not run dsh/)
})

test('dsh launcher processes map to the profile they boot; other processes do not', () => {
  const env = { HOME: '/home/u' }
  const bin = ['/usr/bin/node', '/x/node_modules/@deepseek-ai/dsh/lib/bin.js']
  assert.equal(dshProfileOf([...bin, 'omd', '--no-open', '--port', '43080'], env), '/home/u/.dsh/profiles/omd')
  assert.equal(dshProfileOf([...bin, '--profile', 'omd'], { DSH_HOME: '/d', ...env }), '/d/profiles/omd')
  assert.equal(dshProfileOf(['/usr/bin/node', '/home/u/.npm-global/bin/dsh', '--profile=web'], env), '/home/u/.dsh/profiles/web')
  assert.equal(dshProfileOf([...bin, 'plugin', '--profile', 'omd', 'install'], env), null)
  assert.equal(dshProfileOf(['/usr/bin/node', '/x/.bin/hyperframes', 'preview', '--foreground'], env), null)
  assert.equal(dshProfileOf(['/usr/bin/node', 'omd.js', 'setup'], env), null)
})

test('isProfileRunning finds the dsh launcher, not a leftover agent command that carries DSH_PROFILE_DIR', () => {
  const root = mkdtempSync(join(tmpdir(), 'omd-proc-'))
  const proc = (pid, argv, env) => {
    mkdirSync(join(root, pid))
    writeFileSync(join(root, pid, 'cmdline'), argv.join('\0') + '\0')
    writeFileSync(join(root, pid, 'environ'), Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\0') + '\0')
  }
  try {
    proc('10', ['/usr/bin/node', '/x/.bin/hyperframes', 'preview'], { HOME: '/home/u', DSH_PROFILE_DIR: '/home/u/.dsh/profiles/omd' })
    assert.equal(isProfileRunning('/home/u/.dsh/profiles/omd', root), false)
    proc('11', ['/usr/bin/node', '/x/node_modules/@deepseek-ai/dsh/lib/bin.js', 'omd', '--no-open'], { HOME: '/home/u', DSH_HOME: '/home/u/.dsh' })
    assert.equal(isProfileRunning('/home/u/.dsh/profiles/omd', root), true)
    assert.equal(isProfileRunning('/home/u/.dsh/profiles/omd-next', root), false)
    assert.equal(isProfileRunning('/home/u/.dsh/profiles/omd', join(root, 'missing')), null)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

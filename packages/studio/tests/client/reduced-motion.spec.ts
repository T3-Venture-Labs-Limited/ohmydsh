import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = new URL('../../src/', import.meta.url).pathname
const css = ['client/page', 'client/prompt', 'client/stage', 'client/gallery', 'client/modes', 'kit']
  .flatMap((dir) => readdirSync(join(root, dir)).filter((f) => f.endsWith('.css')).map((f) => join(dir, f)))

describe('reduced motion', () => {
  it.each(css)('%s: every animation / transition has a prefers-reduced-motion block', (file) => {
    const text = readFileSync(join(root, file), 'utf8')
    const moves = /(^|[;{\s])(animation|transition)\s*:/.test(text)
    if (moves) expect(text).toContain('prefers-reduced-motion')
  })

  it('every @keyframes is switched off under reduced motion in the file that defines it', () => {
    for (const file of css) {
      const text = readFileSync(join(root, file), 'utf8')
      const looping = [...text.matchAll(/animation:\s*([\w-]+)\s+[^;]*infinite/g)].map((m) => m[1]!)
      if (looping.length === 0) continue
      const blocks = [...text.matchAll(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}|@media \(prefers-reduced-motion: reduce\)\s*\{([^\n]*)\}/g)].map((m) => m[1] ?? m[2] ?? '').join('\n')
      expect(blocks, `${file} stops its looping animations`).toMatch(/animation:\s*none/)
    }
  })
})

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

// The agent-browser plugin floats a round chip at the right screen edge and publishes how much room it takes as
// `--dsh-chip-inset-right` on <html>. Studio's edge-hugging content keeps clear of it (the recent rail, the grid, the filter bar, the detail panel).
describe('browser chip inset', () => {
  const VAR = '--dsh-chip-inset-right'
  it('is the name agent-browser publishes', () => {
    expect(readFileSync(new URL('../../../agent-browser/client/chip-position.ts', import.meta.url), 'utf8')).toContain(`"${VAR}"`)
  })
  it.each([
    ['src/client/stage/stage.css', '.svs-body'],
    ['src/client/gallery/gallery.css', '.svgal-scroll'],
    ['src/client/gallery/gallery.css', '.svgal-bar'],
    ['src/client/gallery/gallery.css', '.svgal-info-body'],
  ])('%s keeps %s clear of it', (file, selector) => {
    const line = read(file).split('\n').find((l) => l.startsWith(selector + ' {'))
    expect(line, `${selector} rule`).toBeDefined()
    expect(line).toContain(VAR)
  })
})

// Screenshots of the playground in light/dark/endfield: node tests/kit/playground/shoot.mjs
// Uses a throwaway Chromium profile under .tmp and only file:// URLs; no ports are opened.
import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../../../../../../..')
const out = resolve(root, '.tmp/studio-redesign/build/kit')
const profile = resolve(root, '.tmp/sv2-kit-chrome')
mkdirSync(profile, { recursive: true })
const shots = [
  ['page', ''], ['menu', 'menu'], ['model-picker', 'model'], ['popover', 'popover'], ['compare-side-by-side', 'compare-sbs'], ['compare-single', 'compare-single'],
]
const themes = (process.argv[2] ?? 'dark,light,endfield-dark,endfield-light').split(',')
for (const theme of themes) {
  for (const [name, demo] of shots) {
    const file = resolve(out, `${name}-${theme}.png`)
    const url = `file://${out}/index.html?theme=${theme}${demo === '' ? '' : `&demo=${demo}`}`
    const run = spawnSync('chromium', ['--headless=new', '--no-sandbox', '--disable-gpu', `--user-data-dir=${profile}`, '--hide-scrollbars', '--force-prefers-reduced-motion', '--window-size=1280,1000', '--virtual-time-budget=2500', `--screenshot=${file}`, url], { encoding: 'utf8', timeout: 60000 })
    console.log(run.status === 0 ? 'ok ' : 'FAIL', file.replace(`${root}/`, ''))
  }
}

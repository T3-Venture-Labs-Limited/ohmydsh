// Builds the kit playground to .tmp/studio-redesign/build/kit/ : node tests/kit/playground/build.mjs
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'tsdown'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = resolve(here, '../../..')
const out = resolve(pkg, '../../../../.tmp/studio-redesign/build/kit')
const designs = resolve(pkg, '../../../../.tmp/studio-redesign/designs')
mkdirSync(out, { recursive: true })

const PREFIX = '\0css-inline:'
await build({
  config: false,
  entry: { playground: resolve(here, 'main.tsx') },
  outDir: out,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  clean: false,
  dts: false,
  minify: false,
  deps: { alwaysBundle: () => true },
  define: { 'process.env.NODE_ENV': '"production"' },
  outputOptions: { entryFileNames: 'playground.js' },
  plugins: [{
    name: 'css-inline',
    resolveId(source, importer) {
      if (!source.endsWith('.css?inline')) return null
      return PREFIX + resolve(dirname(importer ?? ''), source.slice(0, -'?inline'.length)) + '.mjs'
    },
    load(id) {
      if (!id.startsWith(PREFIX)) return null
      const css = readFileSync(id.slice(PREFIX.length, -'.mjs'.length), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim()
      return `export default ${JSON.stringify(css)};`
    },
  }],
})

copyFileSync(resolve(designs, 'css/tokens.css'), resolve(out, 'tokens.css'))
for (const file of ['lion-before.jpg', 'lion.jpg']) copyFileSync(resolve(designs, 'assets/img', file), resolve(out, file))
writeFileSync(resolve(out, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Studio kit playground</title>
<link rel="stylesheet" href="tokens.css">
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; font: 14px/24px -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); min-height: 100vh; }
  main { max-width: 1100px; margin: 0 auto; padding: 24px 32px 40px; }
  h1 { margin: 0 0 16px; font-size: 20px; } h1 small { font-weight: 400; color: var(--dsw-alias-label-tertiary); font-size: 13px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
  .card { padding: 14px 16px 16px; border-radius: var(--dsw-radius-lg); background: var(--dsw-alias-bg-layer-1); box-shadow: var(--dsw-elevation-stroke); }
  .card.wide { grid-column: span 2; }
  .card h3 { margin: 0 0 10px; font-size: 11.5px; line-height: 16px; letter-spacing: .04em; text-transform: uppercase; color: var(--dsw-alias-label-tertiary); }
  .row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; } .lbl { min-width: 110px; color: var(--dsw-alias-label-secondary); }
  .dock { display: flex; justify-content: center; margin-top: 28px; }
  .composer { width: 774px; max-width: calc(100vw - 32px); padding-top: 8px; border-radius: var(--dsw-radius-panel); background: var(--dsw-specific-input-major); box-shadow: var(--dsw-elevation-soft); }
  .toolrow { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 8px 8px 6px; } .tools { display: flex; align-items: center; gap: 2px; min-width: 0; }
  .plus { width: 28px; height: 28px; margin-right: 8px; border: 0; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: var(--dsw-specific-selector); color: var(--dsw-alias-label-primary); cursor: pointer; }
  .cost { font-size: 12.5px; color: var(--dsw-alias-label-tertiary); padding-right: 8px; }
  .mono { display: inline-flex; width: 18px; height: 18px; align-items: center; justify-content: center; border-radius: 5px; font-size: 8.5px; font-weight: 700; background: var(--dsw-specific-selector); color: var(--dsw-alias-label-primary); flex: none; }
  .ok { color: var(--dsw-alias-state-business-primary); }
</style></head>
<body><div id="root"></div><script src="playground.js"></script></body></html>
`)
console.log('playground built in', out)

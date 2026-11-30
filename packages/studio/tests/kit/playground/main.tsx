// Kit playground: every primitive on one page, rendered with the built CSS and the design's real theme tokens.
// URL: ?theme=dark|light|endfield-dark|endfield-light  &demo=menu|model|aspect|popover|compare-sbs|compare-single
import { createRoot } from 'react-dom/client'
import { useRef, useState } from 'react'
import {
  AutoTextarea, Chip, ChipSelect, Combobox, CompareSlider, IconPlus, Menu, Popover, SegmentedControl, Slider, Stepper,
} from '../../../src/kit/index.ts'
import type { CompareMode, ComboboxOption, MenuEntry } from '../../../src/kit/index.ts'

const params = new URLSearchParams(location.search)
const theme = params.get('theme') ?? 'dark'
const demo = params.get('demo') ?? ''
document.documentElement.className = theme.replace('endfield-', 'endfield ')

const models: ComboboxOption[] = [
  ...[['grok', 'Grok Imagine'], ['gemini-flash', 'Gemini Flash Image']].map(([value, label]) => ({ value: value as string, label: label as string, group: 'Subscriptions', keywords: 'included' })),
  ...[['nb21', 'Nano Banana 2.1'], ['nbp', 'Nano Banana Pro']].map(([value, label]) => ({ value: value as string, label: label as string, group: 'Google' })),
  ...Array.from({ length: 118 }, (_, i) => ({ value: `or${i}`, label: `OpenRouter model ${i + 1}`, group: 'OpenRouter' })),
]
const sessions: MenuEntry[] = [
  { type: 'label', id: 'h', text: 'File new generations in' },
  { id: 's1', label: 'Spring campaign visuals', description: 'myah · 2m', kind: 'radio', checked: true },
  { id: 's2', label: 'Landing page hero', description: 'myah · 1h', kind: 'radio' },
  { id: 's3', label: 'Creator brief, Q4', description: 'myah · 3d', kind: 'radio' },
  { type: 'separator', id: 'sep' },
  { id: 'none', label: 'No session', description: 'Only in the Gallery, under All sessions' },
  { id: 'new', label: 'New session in myah', icon: <IconPlus size={14} /> },
]
const ratios = ['1:1', '3:2', '2:3', '4:3', '16:9', '9:16'].map((value) => ({ value, label: value }))

function Card({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <section className={`card${wide ? ' wide' : ''}`}>
      <h3>{title}</h3>
      <div className="body">{children}</div>
    </section>
  )
}

function App() {
  const [model, setModel] = useState('nb21')
  const [ratio, setRatio] = useState('3:2')
  const [prompt, setPrompt] = useState('Misty alpine lake at dawn, a wooden jetty leading into still water, soft pastel light')
  const [seconds, setSeconds] = useState(6)
  const [creativity, setCreativity] = useState(35)
  const [scope, setScope] = useState<'all' | 'ws' | 'session'>('all')
  const [mode, setMode] = useState<CompareMode>(demo === 'compare-sbs' ? 'side-by-side' : demo === 'compare-single' ? 'single' : 'slider')
  const [popOpen, setPopOpen] = useState(demo === 'popover')
  const popAnchor = useRef<HTMLButtonElement>(null)
  const [checks, setChecks] = useState({ meta: true, grid: false })
  const checkMenu: MenuEntry[] = [
    { type: 'section', id: 'view', label: 'View', items: [
      { id: 'meta', label: 'Show details', kind: 'checkbox', checked: checks.meta },
      { id: 'grid', label: 'Show grid', kind: 'checkbox', checked: checks.grid, shortcut: 'G' },
    ] },
    { type: 'separator', id: 's' },
    { id: 'del', label: 'Delete', danger: true },
  ]
  const modelLabel = models.find((m) => m.value === model)?.label ?? model

  return (
    <main>
      <h1>ohmydsh Studio kit <small>{theme}</small></h1>
      <div className="grid">
        <Card title="Segmented control: icon + count">
          <SegmentedControl id="scope" label="Scope" value={scope} onChange={setScope} options={[
            { value: 'all', label: 'All sessions', count: 148 },
            { value: 'ws', label: 'This workspace', count: 52 },
            { value: 'session', label: 'This session', count: 12 },
          ]} />
        </Card>
        <Card title="Slider + Stepper">
          <div className="row"><span className="lbl">Creativity {creativity}%</span><div style={{ width: 160 }}><Slider label="Creativity" value={creativity} onChange={setCreativity} valueText={(v) => `${v}%`} /></div></div>
          <div className="row"><span className="lbl">Duration</span><Stepper label="Duration" value={seconds} onChange={setSeconds} min={2} max={10} step={2} format={(v) => `${v} s`} /></div>
        </Card>
        <Card title="Chips">
          <div className="row">
            <Chip>Style</Chip><Chip chevron selected>3:2</Chip><Chip aria-pressed="true">Audio</Chip><Chip disabled>Disabled</Chip>
          </div>
          <div className="row">
            <Menu label="More" items={checkMenu} onSelect={(id) => { if (id === 'meta' || id === 'grid') setChecks((c) => ({ ...c, [id]: !c[id] })) }} {...(demo === 'menu' ? { defaultOpen: true, side: 'bottom' as const } : {})}>
              <Chip chevron>Menu</Chip>
            </Menu>
            <Chip ref={popAnchor} chevron onClick={() => setPopOpen((o) => !o)}>Popover</Chip>
            <Popover open={popOpen} onOpenChange={setPopOpen} anchor={popAnchor} label="Settings" side="bottom">
              <div style={{ width: 240, padding: 8, display: 'grid', gap: 8 }}>
                <strong>Popover</strong>
                <span style={{ color: 'var(--dsw-alias-label-secondary)' }}>Anchored, flips and shifts inside the viewport.</span>
                <Slider label="Size" defaultValue={40} />
              </div>
            </Popover>
          </div>
        </Card>
        <Card title="Compare slider" wide>
          <div style={{ maxWidth: 640 }}>
            <CompareSlider before="lion-before.jpg" after="lion.jpg" beforeLabel="Before · 1536 × 1024" afterLabel="After · 4× · 6144 × 4096" mode={mode} onModeChange={setMode} modeSwitch defaultPosition={52} />
          </div>
        </Card>
      </div>

      <div className="dock">
        <div className="composer" data-composer-card="">
          <AutoTextarea value={prompt} onValueChange={setPrompt} aria-label="Prompt" onSubmit={() => {}} />
          <div className="toolrow">
            <div className="tools">
              <button type="button" className="plus" aria-label="Add"><IconPlus size={14} /></button>
              <Combobox
                options={models} value={model} onChange={(v) => setModel(v)} label="Model" side="top" width={456} maxHeight={420} optionHeight={44}
                {...(demo === 'model' ? { defaultOpen: true } : {})}
                footer={<><span>{models.length} models can make images</span><span>Manage providers ↗</span></>}
                renderOption={(o, s) => (<><span className="mono">{o.label.slice(0, 2).toUpperCase()}</span><span className="dk-combo__label">{o.label}</span>{s.selected && <span className="ok">✓</span>}</>)}
              >
                <Chip chevron icon={<span className="mono">{modelLabel.slice(0, 2).toUpperCase()}</span>}>{modelLabel}</Chip>
              </Combobox>
              <ChipSelect<string> label="Aspect ratio" options={ratios} value={ratio} onChange={setRatio} {...(demo === 'aspect' ? {} : {})} />
              <Chip>Style</Chip>
              <Chip>Reference</Chip>
            </div>
            <span className="cost">≈ $0.13</span>
          </div>
        </div>
      </div>
    </main>
  )
}

createRoot(document.getElementById('root') as HTMLElement).render(<App />)

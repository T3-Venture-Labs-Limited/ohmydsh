// Empty stage: icon tile, title, a subtitle naming where results are filed, a fan of four tilted example cards (click fills the prompt),
// then the hero prompt box (passed as children) and a keyboard hint.
import type { ReactNode } from 'react'
import { IconImage, IconVideo } from '../page/icons.js'
import { updateDraft, useStudio, type MakeMode, type Scope } from '../page/studio-store.js'
import { useExamples, type Example } from './examples.js'
import { ts } from './i18n.js'

export interface EmptyStateProps {
  mode: Extract<MakeMode, 'image' | 'video'>
  scope: Scope
  /** The hero prompt box. */
  children?: ReactNode
}

const FAN: readonly { r: string; y: string }[] = [{ r: '-5deg', y: '16px' }, { r: '-1.5deg', y: '0px' }, { r: '1.5deg', y: '6px' }, { r: '5deg', y: '18px' }]

export function ScopeSentence({ scope }: { scope: Scope }) {
  if (scope.source === 'picked' && scope.sessionId === undefined) return <>{ts('emptyFiledNone')}</>
  if (scope.sessionId === undefined) return <>{ts('emptyFiledUnknown')}</>
  const title = scope.sessionTitle
  if (title === undefined) return <>{ts('emptyFiledPrefix')} <b>{ts('scopeOtherSession')}</b>.</>
  return <>{ts('emptyFiledPrefix')} <b>{title}</b>{scope.workspaceTitle !== undefined && <> {ts('emptyFiledIn')} <b>{scope.workspaceTitle}</b></>}.</>
}

export function EmptyState({ mode, scope, children }: EmptyStateProps) {
  const modelId = useStudio((s) => s.drafts[mode].modelId)
  const examples = useExamples(mode, modelId)
  const use = (example: Example): void => {
    updateDraft(mode, { prompt: example.prompt })
    requestAnimationFrame(() => { document.querySelector<HTMLTextAreaElement>('[data-composer-card] textarea')?.focus() })
  }
  const Icon = mode === 'video' ? IconVideo : IconImage
  return (
    <div className="svs-empty" data-empty={mode}>
      <span className="svs-empty-ic"><Icon size={22} /></span>
      <h1>{ts(mode === 'video' ? 'emptyVideoTitle' : 'emptyImageTitle')}</h1>
      <p><span>{ts(mode === 'video' ? 'emptyVideoSub' : 'emptyImageSub')}</span> <ScopeSentence scope={scope} /></p>
      <div className="svs-fan" role="list" aria-label={ts('exampleFan')}>
        {examples.map((example, i) => (
          <button key={example.id} type="button" role="listitem" className={`svs-fc svs-art-${String((i % 4) + 1)}${mode === 'video' ? ' is-video' : ''}`} style={{ '--r': FAN[i]?.r ?? '0deg', '--y': FAN[i]?.y ?? '0px' } as React.CSSProperties} aria-label={ts('exampleUse', { prompt: example.prompt })} title={example.prompt} onClick={() => { use(example) }}>
            <span className="svs-fc-cap">{example.caption}</span>
          </button>
        ))}
      </div>
      {children}
      <div className="svs-hint" aria-hidden="true">
        <span><kbd>Enter</kbd> {ts('emptyHintGenerate')}</span>
        <span><kbd>Shift</kbd> + <kbd>Enter</kbd> {ts('emptyHintNewline')}</span>
        <span>{ts('emptyHintExample')}</span>
      </div>
    </div>
  )
}

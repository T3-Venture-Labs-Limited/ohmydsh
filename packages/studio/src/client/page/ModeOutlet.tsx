// Renders the view registered for the current mode (mode-registry.ts) below the top bar; an unregistered mode shows the placeholder.
// A crashing view is contained here: the top bar keeps working and the user can switch mode or retry.
import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react'
import { dockLabel } from './Dock.js'
import { pt } from './i18n.js'
import { modeViews, type ModeViewProps } from './mode-registry.js'

export function ModePlaceholder({ mode, scope }: ModeViewProps) {
  return (
    <div className="sv-placeholder" data-placeholder-mode={mode}>
      <h2>{pt('placeholderTitle', { mode: dockLabel(mode) })}</h2>
      <p>{pt('placeholderBody')}</p>
      <p className="sv-placeholder-scope">{scope.sessionTitle ?? ''}</p>
    </div>
  )
}

class Boundary extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  override componentDidCatch(error: unknown, info: ErrorInfo): void { console.error('dsh-studio: mode view crashed', error, info.componentStack) }
  override componentDidUpdate(previous: { resetKey: string }): void { if (previous.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false }) }
  override render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <div className="sv-placeholder" role="alert">
        <p>{pt('crashed')}</p>
        <button type="button" className="sv-link" onClick={() => { this.setState({ failed: false }) }}>{pt('reload')}</button>
      </div>
    )
  }
}

export function ModeOutlet(props: ModeViewProps) {
  const View = modeViews[props.mode] ?? ModePlaceholder
  return (
    <div id="sv-outlet" role="tabpanel" aria-labelledby={`sv-dock-${props.mode}`} className="sv-outlet" data-mode={props.mode} data-studio-outlet="">
      <Boundary resetKey={props.mode}>
        <Suspense fallback={<div className="sv-placeholder" role="status">{pt('loading')}</div>}>
          <View {...props} />
        </Suspense>
      </Boundary>
    </div>
  )
}

// Boot-side handle for the Studio page, which lives in the lazy workbench chunk (client.workbench.js): the boot bundle only holds the
// sidebar entry, the scope bridge and this loader.
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'
import { loadWorkbench } from '../workbench-loader.js'
import type { StudioPageProps } from './StudioPage.js'
import { pt } from './i18n.js'

const LazyPage = lazy(() => loadWorkbench().then((m) => ({ default: m.StudioPage as ComponentType<StudioPageProps> })))

export function StudioPageLazy(props: StudioPageProps): ReactElement {
  return (
    <Suspense fallback={<div role="status" style={{ padding: 24, color: 'var(--dsw-alias-label-secondary)', fontSize: 13 }}>{pt('loading')}</div>}>
      <LazyPage {...props} />
    </Suspense>
  )
}

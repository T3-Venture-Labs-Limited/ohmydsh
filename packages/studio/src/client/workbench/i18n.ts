// English-only typed dictionary: a missing key is a compile error, and a locale could be added by swapping `en`.
export const en = {
  selectedN: '{n} selected',
  copy: 'Copy',
  copied: 'Copied',
  upscale: 'Upscale',
  animate: 'Animate',
  openInHyperFrames: 'Open in HyperFrames',
  costProvider: 'provider-reported',
  costEstimate: 'estimate',
  estShort: 'est. {usd}',
  hfTitle: 'HyperFrames Studio',
  hfHint: 'Edit clips, captions and titles in HyperFrames Studio, then bring renders back to the gallery.',
  hfMissing: 'HyperFrames CLI not found',
  hfInstall: 'Install it with: npm i -g hyperframes. Then press Retry.',
  hfOpen: 'Open project',
  hfNew: 'New project',
  hfFromSelection: 'New project from selected clips',
  hfNewEmpty: 'New empty project',
  hfStop: 'Stop preview',
  hfImport: 'Import renders',
  hfImported: 'Imported {n} render(s)',
  hfNoRenders: 'No new renders found',
  hfOpenExternal: 'Open externally',
  hfRemote: 'The preview listens on the machine running ohmydsh. Open this address there:',
  hfStarting: 'Starting preview…',
  hfProjects: 'Projects',
  hfRunning: 'running',
  hfIdle: 'stopped',
  hfSlug: 'Project name',
  hfFailed: 'Could not open HyperFrames',
  hfPickClips: 'Select videos in the gallery first, then open them here.',
  retryBtn: 'Retry',
  hfBack: 'Projects',
  openInStudio: 'Open in Studio',
  toolRunning: 'Working…',
  toolNoAssets: 'No assets in this result.',
  unknownError: 'Something went wrong',
} as const

export type Key = keyof typeof en
export function t(key: Key, params?: Readonly<Record<string, string | number>>): string {
  const raw: string = en[key]
  if (params === undefined) return raw
  return raw.replace(/\{(\w+)\}/g, (_all, name: string) => (name in params ? String(params[name]) : `{${name}}`))
}

// English-only typed dictionary for the stage views (result stage, rail, actions, empty state). A missing key is a compile error.
export const en = {
  // empty state
  emptyImageTitle: 'Image', emptyImageSub: 'Describe a picture and Studio makes it.',
  emptyVideoTitle: 'Video', emptyVideoSub: 'Describe a scene, or start from a frame, and Studio animates it.',
  emptyFiledPrefix: 'Results are filed under', emptyFiledIn: 'in',
  emptyFiledNone: 'Results are not filed under a chat. They only show up in the Gallery.',
  emptyFiledUnknown: 'Open a chat to file results under it. Until then they only show up in the Gallery.',
  emptyHintGenerate: 'generate', emptyHintNewline: 'new line', emptyHintExample: 'Click an example to try it',
  exampleFan: 'Examples to try', exampleUse: 'Use this example: {prompt}',
  // stage
  stage: 'Result', batchLabel: '{n} results', tileAria: 'Result {i} of {n}', openImage: 'Open image', playVideo: 'Play video',
  generating: 'Generating', queued: 'Waiting for a slot', starting: 'Starting…', finishing: 'Finishing…',
  generatingPct: 'Generating · {pct}%', etaSeconds: 'about {n} s left', etaMinutes: 'about {n} min left', etaUnknown: 'This can take a few minutes',
  etaHeadMinutes: 'About {n} min left', etaHeadSeconds: 'About {n} s left', etaHeadUnknown: 'Generating your video',
  videoStatus1: 'Calibrating motion paths…', videoStatus2: 'Building the scene…', videoStatus3: 'Rendering frames…', videoStatus4: 'Polishing the result…',
  startedAgo: 'Started {ago}', cancel: 'Cancel', stop: 'Stop', canceling: 'Canceling…',
  failedTitle: 'Generation failed', failedUnknown: 'The provider did not say why.', canceledTitle: 'Canceled', canceledBody: 'This generation was canceled.', attentionTitle: 'Needs attention',
  retry: 'Retry', retrying: 'Retrying…', dismiss: 'Dismiss', loadingResult: 'Loading result…', missing: 'This result is no longer available.',
  // meta
  imagesCount: '{n} image', imagesCountPlural: '{n} images', videoSeconds: '{n} s', withAudio: 'with audio', noAudio: 'no audio', justNow: 'Just now', ago: '{t} ago',
  scopeSession: '{session} · {workspace}', scopeNoSession: 'No session', scopeOtherSession: 'Another chat',
  // actions
  actions: 'Result actions', reuse: 'Reuse settings', variations: 'Variations', copyPrompt: 'Copy prompt', copied: 'Copied', downloadAll: 'Download all', download: 'Download', delete: 'Delete',
  sendTo: 'Send to', toVideo: 'Video', toEdit: 'Edit', toEnhance: 'Enhance', toRestyle: 'Restyle', extend: 'Extend',
  reuseFailed: 'Could not load these settings', variationsFailed: 'Could not start a variation', variationsStarted: 'Variation started', downloadFailed: 'Could not download', copyFailed: 'Could not copy', deleteFailed: 'Could not delete',
  deleteTitle: 'Delete {n}?', deleteOne: 'this result', deleteMany: '{n} results', deleteBody: 'This removes the files from your Studio library. It cannot be undone.', deleteConfirm: 'Delete', deleted: 'Deleted',
  // tile quick actions
  favourite: 'Favourite', unfavourite: 'Remove from favourites', more: 'More actions', open: 'Open', copyImage: 'Copy image', useAsReference: 'Use as reference', upscale: 'Upscale', video: 'Video', edit: 'Edit', imageCopied: 'Image copied', promptCopied: 'Prompt copied',
  // video player
  play: 'Play', pause: 'Pause', mute: 'Mute', unmute: 'Unmute', fullscreen: 'Fullscreen', exitFullscreen: 'Exit fullscreen', seek: 'Seek', audio: 'Audio', openFullscreen: 'Open in lightbox',
  // rail
  recent: 'Recent', recentAria: 'Recent results', allInGallery: 'All in Gallery', railItem: '{what}: {prompt}', railVideo: 'Video', railImage: 'Image',
  // lightbox
  lightbox: 'Preview', close: 'Close', previous: 'Previous', next: 'Next', details: 'Details', lineage: 'Lineage', prompt: 'Prompt', negativePrompt: 'Negative prompt', model: 'Model', size: 'Size', created: 'Created', cost: 'Cost', seed: 'Seed', params: 'Settings', source: 'Source', fromChat: 'Chat', openChat: 'Open chat', untitledChat: 'Untitled chat',
  parents: 'Made from', children: 'Made with this', thisAsset: 'This result', lineageEmpty: 'This result was not made from other media, and nothing was made from it yet.', unknownModel: 'Unknown model', actionsHead: 'Actions',
  // prompt placeholder (until the prompt box lands)
  promptPlaceholderImage: 'Describe an image and press Enter…', promptPlaceholderVideo: 'Describe a video and press Enter…',
} as const
export type Key = keyof typeof en

export function ts(key: Key, vars?: Readonly<Record<string, string | number>>): string {
  let text: string = en[key]
  if (vars !== undefined) for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, String(value))
  return text
}

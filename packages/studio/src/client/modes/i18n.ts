// English-only typed dictionary for the Edit / Enhance / Restyle views (svm-). A missing key is a compile error; a locale would swap `en`.
export const en = {
  // drop zone
  dropEditTitle: 'Drop an image to edit', dropEnhanceTitle: 'Drop an image or a video to enhance', dropRestyleTitle: 'Drop a video to restyle',
  dropHint: 'Drop {what}, paste with Ctrl+V, or pick one from the Gallery', whatImage: 'an image', whatVideo: 'a video', whatMedia: 'an image or a video',
  upload: 'Upload', gallery: 'Gallery', recentPicks: 'Recent', dropOver: 'Drop to use as source', uploading: 'Uploading…', uploadFailed: 'Could not upload that file', wrongKind: 'This mode takes {what}.',
  dropSub: 'Your picture stays in the Studio library; the original is never changed.', dropSubVideo: 'Your video stays in the Studio library; the original is never changed.',
  pickAria: 'Use {title} as the source',
  // versions rail
  versions: 'Versions', versionsAria: 'Versions of this source', source: 'Source', sourceNow: 'current source', versionItem: '{label}{note}',
  // edit canvas
  palette: 'Edit tools', brush: 'Brush', eraser: 'Eraser', expand: 'Expand', undo: 'Undo', redo: 'Redo', clear: 'Clear mask',
  brushHud: 'Brush {n} px', maskCovers: 'Mask covers {pct}%', maskCoversLess: 'Mask covers <1%', maskEmpty: 'Paint over the area to change', maskFull: 'The mask covers everything. Leave something to keep.',
  maskFailed: 'Could not save the mask', canvasAria: 'Source image: paint the area to change', maskLabel: 'Mask',
  sourceImageAlt: 'Source image', versionImageAlt: 'Version {label}',
  expandHud: 'Canvas {w} × {h}', expandPad: '+{n} px', expandHandle: 'Grow {side}', expandPreparing: 'Preparing canvas…', expandFailed: 'Could not prepare the canvas', expandTooBig: 'The canvas can be at most 8192 px on a side.', expandNone: 'Drag a handle to grow the canvas.',
  sideTop: 'top', sideRight: 'right', sideBottom: 'bottom', sideLeft: 'left',
  viewing: 'Viewing {label}. Continue from it to edit it.',
  // actions
  actions: 'Edit actions', showMask: 'Show mask', hideMask: 'Hide mask', reset: 'Reset', continueFrom: 'Continue from this version', continued: 'Now editing this version',
  download: 'Download', sendTo: 'Send to', toEnhance: 'Enhance', toVideo: 'Video', toEdit: 'Edit', useRef: 'Use as reference',
  resetDone: 'Mask and canvas reset',
  // job states
  generating: 'Generating', failed: 'Edit failed', failedUnknown: 'The provider did not say why.', retry: 'Retry', dismiss: 'Dismiss', cancel: 'Cancel',
  // shortcuts (tooltip text)
  keyBrush: 'Brush (B)', keyEraser: 'Eraser (E)', keyExpand: 'Expand canvas (X)', keyUndo: 'Undo (Ctrl+Z)', keyRedo: 'Redo (Ctrl+Shift+Z)', keyClear: 'Clear mask', keyBrushSize: 'Brush size: [ and ]',
  // compare
  before: 'Before', after: 'After', beforeSize: 'Before · {size}', afterSize: 'After · {size}', beforeDur: 'Before · {size}', labelSource: 'Source', labelResult: 'Result',
  viewSlider: 'Slider', viewSide: 'Side by side', viewSingle: 'Single', viewResultOnly: 'Result only', viewGroup: 'Comparison view',
  zoom: 'Zoom', zoomFit: 'Fit', zoomMenu: 'Zoom level', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoomPercent: '{n}%', zoomHint: 'Scroll to zoom, drag to pan',
  compareAria: 'Compare source and result', enhancedWith: 'Enhanced with {model}', sourceOnly: 'This is the source. Pick a scale and generate to compare.', resultPending: 'The result will appear here.',
  // video transport
  play: 'Play', pause: 'Pause', mute: 'Mute', unmute: 'Unmute', seek: 'Seek', transport: 'Video controls', videoFailed: 'This video could not be played.',
  // restyle
  sourceSeconds: '{n} s', panelSource: 'Source', panelResult: 'Restyled', styleLine: '{style} · {strength}%', original: 'Original',
  // misc
  loading: 'Loading…', missing: 'This result is no longer available.', close: 'Close',
} as const
export type Key = keyof typeof en

export function tm(key: Key, vars?: Readonly<Record<string, string | number>>): string {
  let text: string = en[key]
  if (vars !== undefined) for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, String(value))
  return text
}

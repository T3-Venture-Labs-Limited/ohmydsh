// English-only typed dictionary for the prompt box (svp-): a missing key is a compile error; a locale would swap `en`.
export const en = {
  // placeholders per mode
  phImage: 'Describe an image…', phVideo: 'Describe the shot…', phEdit: 'Describe the change…', phEnhance: 'Optional: describe details to add', phRestyle: 'Describe the new look…',
  promptAria: 'Prompt',
  // attach + tiles
  attach: 'Add input', attachAria: 'Add an image or video', attachNone: 'Nothing to attach in this mode',
  addTile: 'Add {slot}', replaceTile: 'Change {slot}', removeTile: 'Remove {slot}',
  slotReference: 'Reference', slotStart: 'Start frame', slotEnd: 'End frame', slotSourceImage: 'Source image', slotSource: 'Source', slotSourceVideo: 'Source video', slotMask: 'Mask',
  endNeedsStart: 'Add a start frame first', endUnsupported: 'This model has no end frame', noRefs: 'This model takes no reference images', slotFull: 'All {n} slots are used',
  pickUpload: 'Upload from computer', pickPaste: 'Paste from clipboard', pickGallery: 'From Gallery', pickRecentSession: 'Recent in this chat', pickRecent: 'Recent', pickEmpty: 'Nothing to pick yet.', pickUploading: 'Uploading…', pickLoading: 'Loading…',
  pickPasteEmpty: 'The clipboard has no {kind}', pickPasteDenied: 'The browser did not allow reading the clipboard. Use Ctrl+V in the prompt instead.', uploadFailed: 'Upload failed', wrongKind: 'That slot takes {kind}',
  dropHere: 'Drop to add', kindImage: 'an image', kindVideo: 'a video', kindMedia: 'an image or a video',
  // chips
  chips: 'Prompt settings',
  model: 'Model', modelNone: 'Choose a model', modelSearch: 'Search models', modelEmpty: 'No models for this mode', modelCount: '{n} models can do this', modelManage: 'Manage providers',
  subscriptions: 'Subscriptions', addKey: 'Add key', signIn: 'Sign in', addKeyShort: 'Add a key', included: 'Included', noKeyHint: 'Add this provider’s key to use it', noSignInHint: 'Sign in to this subscription to use it', alsoVia: 'also on {providers}', checking: 'Checking…',
  badgeImages: '{n} images', badgeRefs: 'Refs ×{n}', badgeFrames: 'Start + end frame', badgeStart: 'Start frame', badgeAudio: 'Audio', badgeFast: 'fast', badgeQuality: 'quality', badgeDraft: 'draft', badge4k: '4K', badgeInpaint: 'Inpaint', badgeVideoIn: 'Video in', badgeUpscale: 'Upscale',
  descQuality: 'Highest quality; slower and pricier', descValue: 'Balanced quality and cost', descDraft: 'Fast drafts, lowest cost', descSub: 'On your {provider} subscription',
  aspect: 'Aspect ratio', aspectAuto: 'Auto', count: 'Images per run', countN: '{n} images', style: 'Style', styleNone: 'No style', styleSearch: 'Search styles', styleClear: 'Remove style', styleHint: 'Wraps your prompt in the style’s wording.',
  reference: 'Reference', refsN: 'Reference ×{n}', params: 'More settings', paramsEmpty: 'This model has no more settings.',
  duration: 'Duration', durationDec: 'Shorter', durationInc: 'Longer', resolution: 'Resolution', audio: 'Audio', audioOn: 'Audio on', audioOff: 'Audio off',
  editMode: 'Edit mode', modeEdit: 'Edit', modeInpaint: 'Inpaint', modeExpand: 'Expand', brush: 'Brush', brushSize: 'Brush size', strength: 'Strength', scale: 'Scale', creativity: 'Creativity', keepMotion: 'Keep motion', target: 'Target',
  negative: 'Negative prompt', negativeHint: 'What to avoid', seedRandom: 'Random', pxUnit: '{n} px',
  // cost + send
  costIncluded: 'Included', costAddKey: 'Add a key', costSignIn: 'Sign in', costUnknown: 'Price unknown', costEstimating: '…', costAria: 'Estimated cost: {value}',
  send: 'Generate', sendBusy: 'Starting…', sendAria: 'Generate',
  // hints
  needModel: 'Choose a model first.', needPrompt: 'Describe what you want to make.', needInput: 'Add {slot} to continue.', needMask: 'Paint a mask on the source image first.', needKey: '{provider} needs an API key.', needSignIn: 'Sign in to {provider} in Studio settings.',
  submitFailed: 'Could not start the job',
  keysHint: 'Enter generates · Shift+Enter adds a line',
} as const
export type Key = keyof typeof en

export function prt(key: Key, vars?: Readonly<Record<string, string | number>>): string {
  let text: string = en[key]
  if (vars !== undefined) for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, String(value))
  return text
}

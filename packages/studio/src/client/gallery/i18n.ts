// English-only typed dictionary of the Gallery view (filter bar, grid, select bar, detail). A missing key is a compile error.
export const en = {
  gallery: 'Gallery',
  // filter bar
  scopeLabel: 'Which generations to show',
  scopeAll: 'All sessions', scopeWorkspace: 'This workspace', scopeSession: 'This session',
  scopeWorkspaceNone: 'Open a chat in a workspace to use this filter', scopeWorkspaceNoSession: 'Not available while "No session" is picked',
  scopeSessionNone: 'Open a chat to use this filter', scopeSessionNoSession: 'Not available while "No session" is picked',
  searchPrompts: 'Search prompts', searchLabel: 'Search the gallery',
  kindLabel: 'Media type', kindAll: 'All', kindImages: 'Images', kindVideos: 'Videos',
  favourites: 'Favourites', model: 'Model', anyModel: 'Any model', modelsHere: 'In this gallery', modelsAll: 'All models', modelSearch: 'Search models…',
  sort: 'Sort', sortNewest: 'Newest', sortOldest: 'Oldest', sortLabel: 'Sort order',
  tileSize: 'Tile size', smaller: 'Smaller tiles', larger: 'Larger tiles',
  more: 'More', select: 'Select items', selectOn: 'Selecting', noSessionOnly: 'Only items without a session', showHelpers: 'Show helper images', showHelpersHint: 'Masks and grown canvases made by Edit', filterByTag: 'Filter by tag…', filterByCollection: 'Filter by collection…',
  importFiles: 'Import files…', importAgent: 'Import agent images and videos…', importLegacy: 'Import from Image Studio…', spend: 'Spend…', stored: '{size} stored',
  pinnedWorkspace: 'Workspace: {name}', removeFilter: 'Remove filter', tagChip: 'Tag: {name}', collectionChip: 'Collection: {name}', noSessionChip: 'No session',
  tagFilterTitle: 'Filter by tag', collectionFilterTitle: 'Filter by collection', anyTag: 'Any tag', anyCollection: 'Any collection', apply: 'Apply',
  // grid
  loading: 'Loading the gallery…', loadingMore: 'Loading more…', itemsN: '{n} items', itemN: '1 item', itemsMore: '{n}+ items',
  today: 'Today', yesterday: 'Yesterday', selectDay: 'Select all in {day}', deselectDay: 'Deselect all in {day}',
  openItem: 'Open {title}', untitled: 'Untitled', favourite: 'Add to favourites', unfavourite: 'Remove from favourites', selectItem: 'Select', deselectItem: 'Deselect',
  qaEdit: 'Edit', qaVideo: 'Video', qaEnhance: 'Enhance', qaRestyle: 'Restyle', qaDownload: 'Download', videoDuration: 'Video, {time}',
  errorTitle: 'The gallery could not be loaded', retry: 'Try again',
  emptyAll: 'Your gallery is empty', emptyAllHint: 'Generate something, drop a file here, or import what the agent made in your chats.', createSomething: 'Create something',
  emptySession: 'Nothing in this session yet', emptySessionHint: 'Generations made while this chat is the scope land here.',
  emptyWorkspace: 'Nothing in this workspace yet', emptyWorkspaceHint: 'Generations made in chats of this workspace land here.',
  emptyPinned: 'Nothing in {name}', emptyMatches: 'Nothing matches these filters', emptyMatchesHint: 'Loosen a filter or clear them all.',
  showAllSessions: 'Show all sessions', clearFilters: 'Clear filters', dropToImport: 'Drop images or videos to import them', importing: 'Importing…', importedN: '{n} imported',
  // select bar
  selectedN: '{n} selected', downloadZip: 'Download (zip)', sendToEdit: 'Send to Edit', sendToVideo: 'Send to Video', sendToEnhance: 'Send to Enhance', makeVideoEdit: 'Make a video edit',
  addToCollection: 'Add to collection', newCollection: 'New collection…', collectionName: 'Collection name', create: 'Create', cancel: 'Cancel', addTag: 'Add tag…', tagPrompt: 'Tag', tagName: 'Tag name',
  favouriteAll: 'Favourite all', delete: 'Delete', clear: 'Clear selection', selectionActions: 'Selection actions', moreActions: 'More actions',
  confirmDeleteTitle: 'Delete {n} item(s)?', confirmDeleteBody: 'They are hidden now and purged after 30 days.', zipFailed: 'The zip could not be built', zipDone: 'Zip ready',
  added: 'Added to the collection', tagged: 'Tagged', collectionCreated: 'Collection created', deleted: '{n} deleted', videoEditTitle: 'Video edit (HyperFrames)',
  // detail
  details: 'Details', back: 'Gallery', backLabel: 'Back to the gallery', previous: 'Previous', next: 'Next', closeDetail: 'Close details', positionOf: '{n} of {total}',
  prompt: 'Prompt', negativePrompt: 'Negative prompt', copy: 'Copy', copied: 'Copied', copySeed: 'Copy seed',
  fieldModel: 'Model', fieldSize: 'Size', fieldSeed: 'Seed', fieldParams: 'Params', fieldCreated: 'Created', fieldSource: 'Source', fieldFile: 'File', fieldRating: 'Rating',
  imported: 'Imported', madeByTool: 'Made by {tool}', included: 'Included', unknownModel: 'Unknown model',
  session: 'Session', workspace: 'Workspace', openChat: 'Open chat', deletedChat: 'Deleted chat', noSession: 'No session', noSessionHint: 'Not filed under a chat', filter: 'Filter', filterWorkspaceHint: 'Show only this workspace',
  imagesN: '{n} images', imageN: '1 image', videosN: '{n} videos', videoN: '1 video', noWorkspace: 'No workspace known',
  lineage: 'Lineage · made from', lineageNone: 'Not made from or into anything else yet.', thisImage: 'This image', thisVideo: 'This video', moreN: '+{n}',
  roleSource: 'Source', roleReference: 'Reference', roleMask: 'Mask', roleFirstFrame: 'Start frame', roleLastFrame: 'End frame', roleVideo: 'Video', roleUpscaleOf: 'Original', roleExtendOf: 'Extended from',
  opGenerate: 'Generated', opEdit: 'Edit', opInpaint: 'Inpaint', opUpscale: 'Upscale', opAnimate: 'Video', opRestyle: 'Restyle', opExtend: 'Extension',
  reuseSettings: 'Reuse settings', sendToVideoShort: 'Send to Video', sendToEditShort: 'Send to Edit', sendToEnhanceShort: 'Send to Enhance', sendToRestyle: 'Send to Restyle', useAsReference: 'Use as reference',
  tags: 'Tags', addTagPlaceholder: 'Add tag…', removeTag: 'Remove {tag}', collections: 'Collections', noCollections: 'No collections yet', download: 'Download', openFile: 'Open the file in a tab',
  deleteOne: 'Delete this item?', deleting: 'Deleting…', couldNotLoadDetail: 'Could not load the details', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoomFit: 'Fit to view', zoomLevel: 'Zoom {percent}%',
  viewerLabel: 'Viewer', videoUnavailable: 'This video could not be played.', imageUnavailable: 'This image could not be loaded.', nothingToShow: 'This item is not available any more.',
  // dialogs
  close: 'Close', confirm: 'Delete',
  spendTitle: 'Spend', spendHint: 'Recorded costs of generated assets: provider-reported when available, otherwise estimates.', last7: 'Last 7 days', last30: 'Last 30 days', allTime: 'All time', range: 'Range',
  total: 'Total', perDay: 'Per day', perProvider: 'Per provider', noSpend: 'No recorded spend in this range.', assetsN: '{n} asset(s)',
  importAgentTitle: 'Import agent images and videos', importAgentBusy: 'Importing…', importAgentRun: 'Import now', importAgentDone: 'Import finished',
  importAgentHint: 'Looks through your existing chats and the agent media folders and adds everything the agent generated that is not in the gallery yet. Nothing is moved or deleted.',
  importedCount: 'Imported', alreadyThere: 'Already there', skipped: 'Skipped', failed: 'Failed', scannedChats: 'Chats scanned', scannedFiles: 'Files scanned', lastRun: 'Last run',
  legacyTitle: 'Import from Image Studio', legacyHint: 'One-time import of the old Image Studio gallery stored in this browser. Safe to run again: items already imported are skipped.', legacyRun: 'Import', legacyFound: '{n} items found in the old gallery ({left} still to import).',
  legacySummary: 'Imported {imported}, skipped {skipped}, missing {missing}.', galleryRecords: 'Gallery records', originalFiles: 'Original files',
  unknownError: 'Something went wrong',
} as const
export type Key = keyof typeof en

export function gt(key: Key, vars?: Readonly<Record<string, string | number>>): string {
  let text: string = en[key]
  if (vars !== undefined) for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, String(value))
  return text
}

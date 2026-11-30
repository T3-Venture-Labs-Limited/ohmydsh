/**
 * Entry of the lazy workbench chunk (lib/client.workbench.js): the Studio page (all modes and the Gallery) and the inline tool cards. The boot bundle loads it through ../workbench-loader.ts on first use.
 */
export { StudioToolCard, parseToolText } from './tool-card.js'
export type { ToolCardData } from './tool-card.js'
export { StudioPage } from '../page/index.js'
export type { StudioPageProps } from '../page/index.js'

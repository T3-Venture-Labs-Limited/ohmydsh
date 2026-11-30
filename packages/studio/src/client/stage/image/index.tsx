import type { ModeViewProps } from '../../page/mode-registry.js'
import { StageView } from '../StageView.js'

export function ImageView({ scope }: ModeViewProps) { return <StageView mode="image" scope={scope} /> }

import type { ModeViewProps } from '../../page/mode-registry.js'
import { StageView } from '../StageView.js'

export function VideoView({ scope }: ModeViewProps) { return <StageView mode="video" scope={scope} /> }

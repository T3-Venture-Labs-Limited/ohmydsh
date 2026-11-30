// Example prompts for the empty state. Built-in sets (no network, no third-party images: the cards are CSS art), or the chosen model's own examples
// when the host knows them (api.examples, Replicate models with a token): only their prompts are used, never their hot-linked thumbnails.
import { useEffect, useState } from 'react'
import { api } from '../workbench/api.js'

export interface Example { id: string; caption: string; prompt: string }
export type ExampleKind = 'image' | 'video'

export const BUILTIN_EXAMPLES: Record<ExampleKind, readonly Example[]> = {
  image: [
    { id: 'img-daisies', caption: 'Woman with daisies, golden hour', prompt: 'Portrait of a woman in sunglasses holding a bunch of daisies, golden hour light, shallow depth of field, film photograph' },
    { id: 'img-fawn', caption: 'Fawn in warm forest light', prompt: 'A young fawn standing in a sunlit forest clearing, warm backlight, soft bokeh, wildlife photography' },
    { id: 'img-sparkler', caption: 'Sparkler on a teal evening', prompt: 'Hands holding a lit sparkler at dusk, teal evening sky, sparks trailing in the air, cinematic night photograph' },
    { id: 'img-tower', caption: 'Glass tower, looking up', prompt: 'Looking straight up at a glass skyscraper, strong perspective lines, clear blue sky, architectural photography' },
  ],
  video: [
    { id: 'vid-waterfall', caption: 'Waterfall with a rainbow', prompt: 'Slow push-in toward a waterfall, rainbow in the mist, a lone hiker watching, golden hour, gentle handheld motion' },
    { id: 'vid-city', caption: 'City at dusk, time-lapse', prompt: 'Time-lapse of a city skyline at dusk, lights switching on, clouds streaking past, smooth locked-off camera' },
    { id: 'vid-wave', caption: 'Wave in slow motion', prompt: 'A turquoise ocean wave curling and breaking in slow motion, sunlight through the water, macro detail of the spray' },
    { id: 'vid-fog', caption: 'Fog rolling through pines', prompt: 'Fog slowly rolling through a pine forest at sunrise, shafts of light, drifting camera at ground level' },
  ],
}

const clip = (text: string, n: number): string => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text)
const asText = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined)

/** Four examples: the model's own prompts where available (topped up with the built-in set), else the built-in set. */
export function useExamples(kind: ExampleKind, modelId: string | undefined): readonly Example[] {
  const [remote, setRemote] = useState<readonly Example[]>([])
  useEffect(() => {
    setRemote([])
    if (modelId === undefined || !modelId.startsWith('replicate:')) return
    let live = true
    api.examples(modelId).then((r) => {
      if (!live || !r.available) return
      const out: Example[] = []
      for (const [i, e] of r.examples.entries()) {
        const prompt = asText(e.input?.['prompt']) ?? asText(e.summary)
        if (prompt === undefined) continue
        out.push({ id: `model-${String(i)}`, caption: clip(asText(e.title) ?? prompt, 46), prompt })
        if (out.length === 4) break
      }
      setRemote(out)
    }, () => undefined)
    return () => { live = false }
  }, [modelId])
  return [...remote, ...BUILTIN_EXAMPLES[kind]].slice(0, 4)
}

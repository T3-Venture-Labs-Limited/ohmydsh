# @t3labs/ohmydsh-studio

A personal image and video studio for [DeepSeek Harness](https://github.com/deepseek-ai) (DSH 0.2.2-rc.x): generate, edit,
inpaint, outpaint, upscale and animate, with a searchable library that remembers where every result came from.
Hard fork of [`shanliuling/dsh-image-gen`](https://github.com/shanliuling/dsh-image-gen) (Apache-2.0); see [NOTICE](NOTICE).

Status: **0.2.0**. Everything below is implemented and tested; what has only been tested against recorded responses (no live
key was available) is listed under [Verification status](#verification-status).

![Studio's Image mode: a finished batch, the recent rail on the right and the prompt box underneath](docs/images/studio-image-result.webp)

## What you get

- **A Studio page in the left menu.** One click opens a full page (not a tab inside a chat): a mode bar at the top
  (**Image, Video, Edit, Enhance, Restyle, Gallery**), the scope pill that says where results are filed, a jobs indicator and, on
  the right, a rail of your most recent results. Studio follows the chat you came from: results are filed under that chat and
  its workspace, and the Gallery can show **All**, **This workspace** or **This session**.
- **A prompt box that works like the chat box.** Describe what you want and press Enter (Shift+Enter for a new line). Chips
  under the text pick the model (searchable, with price or "Included" for subscriptions), the shape, how many, a style, reference
  images and the model's own options; only controls the chosen model supports are shown. Drop, paste or pick files to use as
  references, first/last frames or sources.
- **Image and Video** show results big (a 2×2 batch for images, a player for videos), keep a short recent rail, and offer the next
  step on every result: variations, reuse settings, send to Edit / Enhance / Video.
- **Edit** paints a mask or expands the canvas, keeps every version, and compares before and after. **Enhance** upscales with a
  before/after slider. **Restyle** changes a video or an image with a prompt, with a synced side-by-side player.
- **Gallery** is the whole library on one screen: a justified grid that stays smooth with thousands of items, filters (images,
  videos, favourites, model, search of prompts and tags), day headers, multi-select (favourite, tag, collect, ZIP, delete) and a
  detail view with the prompt, settings, cost and **lineage** (what each result was made from and what came from it).
- **Operations**: generate (text, references, first/last frame), edit, inpaint, outpaint, upscale (image and video), animate,
  restyle and extend video.
- **Providers**: OpenRouter, Replicate, Google Gemini (key), Grok and Google subscriptions, OpenAI, OpenAI-compatible relays,
  xAI, local ComfyUI workflows. Models and their parameters come from the providers' own catalogs, so new models appear
  without a release.
- **Agent tools**: `studio_make`, `studio_models`, `studio_job`, `studio_gallery`. Attach an image in the chat and say what to
  change; tool cards in the chat have an **Open in Studio** button.
- **HyperFrames hand-off**: send clips and images to a HyperFrames project from the Gallery and import the finished renders back.
- **Honest costs**: estimate before, recorded cost after, no spending caps.
- Follows your theme: it uses DSH's own colours, so the Endfield look and light/dark apply automatically.

| | |
|---|---|
| ![Gallery: day headers and a justified grid](docs/images/studio-gallery.webp) | ![Gallery detail: viewer, prompt, settings and lineage](docs/images/studio-gallery-detail.webp) |
| ![Edit: paint a mask or expand the canvas](docs/images/studio-edit.webp) | ![Enhance: before/after slider](docs/images/studio-enhance.webp) |
| ![Restyle: synced side-by-side](docs/images/studio-restyle.webp) | ![Image mode before the first prompt](docs/images/studio-image-empty.webp) |

End-user guide (keys, flows, limits, prices): [docs/DETAIL.md](docs/DETAIL.md).

## Quick start

1. Install the plugin in your DSH profile and restart.
2. **Settings → Plugins → Dsh Studio**: add `OPENROUTER_API_KEY` (and optionally `REPLICATE_API_TOKEN`, `GEMINI_API_KEY`), or
   sign in to a subscription. Keys are stored with DSH credentials; the same names work as environment variables.
3. Click **Studio** in the left menu (pin it from **More** if it is hidden), or ask the agent for a picture.

## Costs and limits in one minute

Estimates are shown before every job and may be lower than the real bill (audio on video models is the usual surprise). There
is no spending cap. Video upscale/restyle of an OpenRouter clip works for about 24 h after generating it; Replicate output
links expire after an hour (results are downloaded immediately). Jobs survive restarts and are never sent twice. Details in
[docs/DETAIL.md](docs/DETAIL.md).

## Coming from dsh-image-gen

Studio runs next to the old plugin (own ids, routes, tools, credentials and storage). In the Gallery's **⋯** menu use **Import from Image Studio** to copy your old gallery and vault, then follow [docs/RETIRE-IMAGE-GEN.md](docs/RETIRE-IMAGE-GEN.md) to remove it.

## Verification status

| Area | Status |
|---|---|
| OpenRouter images, edit, video, FLUX 3, GPT Image inpaint/outpaint | verified live, with recorded costs |
| Agent tool calls (edit a pasted image, batches), library lineage, workspace save | verified live in a dev session |
| HyperFrames project creation, loopback preview, render import | verified against the real CLI 0.9.41 |
| Replicate (all models), Google direct (Nano Banana, Gemini Omni) | tested against recorded responses only; needs a key to verify live |
| Video upscale through OpenRouter | request accepted; the provider never finished the job in our test |
| Legacy gallery import | host side tested (attachments and vault); the Gallery dialog reads the old plugin's browser gallery, which needs a real old gallery to try |
| The v2 UI (page, prompt box, modes, Gallery) | tested with jsdom specs and driven in a browser against a fake provider; not yet tried with live paid models |
| Schema v3 upgrade (workspace filter) | run on a copy of a real library and on a 5,000-asset synthetic one; see `tests/v2/scopes-*.spec.ts` |

## Develop

```sh
pnpm install
pnpm run check      # typecheck + token lint + tests + build + artifact check
```

- Host half `src/index.ts` → `lib/index.js` (tools, HTTP API under `/plugins/dsh-studio/v2`, job runner, asset store on
  `node:sqlite`). Browser half `src/client/index.tsx` → `lib/client.js` (about 140 kB: the left-menu entry, the scope bridge,
  tool cards and the settings card) plus one lazy chunk, `client.workbench.js`, which holds the whole Studio page and loads on
  first open.
- Client layout: `src/client/page` (shell, dock, scope), `prompt` (prompt box and chips), `stage` (results), `gallery`, `modes`
  (Edit, Enhance, Restyle); `src/client/workbench` keeps the shared data layer (`api`, `live`, `store`) and the tool cards.
- Provider adapters live in `src/v2/providers/` behind one `ProviderAdapter` interface; add a provider by implementing it and
  registering it in `src/v2/wire.ts`. Contract tests use recorded fixtures in `tests/v2/fixtures/`.
- `src/kit/` is a source copy of `dsh-kit/ui`; new UI uses it. `tools/token-lint.mjs` fails on unknown theme tokens and on
  literal colours outside `artwork/` paths.
- The HTTP API is documented and drift-tested in [docs/API.md](docs/API.md).
- Live tests (they spend real money) are opt-in: `LIVE_OPENROUTER=1 npx vitest run --config vitest.live.config.ts`.

### Install from source

```sh
dsh plugin --profile <profile> add "@t3labs/ohmydsh-studio@link:$PWD"
# then restart DSH
```

Link only after `pnpm run build` has produced `lib/index.js`, `lib/client.js` and `lib/client.workbench.js`; a missing client bundle can stop DSH from starting.

## License

Apache-2.0. Original work (c) shanliuling and contributors; modifications (c) 2026 Superdao (deestax). See [NOTICE](NOTICE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

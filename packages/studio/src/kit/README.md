# Studio kit (src/kit)

Token-only React primitives (`--dsw-*`, classes prefixed `dk-`), CSS injected once by `useKitStyles()` (ref-counted). Import from `src/kit/index.ts`.
Credits: see NOTICE (DeepSeek Harness MIT sources). Tests: `tests/kit/*.spec.ts` (jsdom, helpers in `tests/kit/helpers.ts`).
Playground + screenshots: `node tests/kit/playground/build.mjs && node tests/kit/playground/shoot.mjs` -> `.tmp/studio-redesign/build/kit/`.

| Primitive | Use |
|---|---|
| `Popover` | `<Popover open onOpenChange={(open, reason) => …} anchor={ref} side="top" align="start" label="…">`; portal, flip+shift, Esc/outside/focus-out, focus return, anchor aria wiring, nested layers. `useDisclosure()` for state. |
| `Menu` | `<Menu label items onSelect>{trigger}</Menu>`; items, `kind: 'radio' \| 'checkbox'`, sections, separators, typeahead, arrows. `MenuList` for custom popovers. |
| `Combobox` / `SearchList` | searchable grouped listbox, `aria-activedescendant`, virtualised past 60 rows, `renderOption`, `optionHeight`, `footer`. |
| `Chip`, `ChipSelect` | composer chip (28px). `ChipSelect` = chip + Menu (or `searchable` Combobox). |
| `AutoTextarea` | auto-grow (cap 336px), Enter submits / Shift+Enter newline, IME-safe, `onPasteFiles`, `onDropFiles`. |
| `Slider`, `Stepper` | keyboard-stepped range; `− value +` spinbutton. |
| `CompareSlider` | `slider` / `side-by-side` / `single` modes, draggable keyboard divider, optional `modeSwitch`; `CompareModeSwitch` standalone. |
| `SegmentedControl` | options accept `icon` and `count`. |

Endfield: no radii outside `--dsw-radius-*`; circles (`50%`) are re-squared by the theme plugin's rules. Media overlays in CompareSlider are marked `artwork`.

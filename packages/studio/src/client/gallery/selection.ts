// Pure selection logic of the Gallery: click / shift-click ranges / ctrl-click toggles / select-all-in-day. Selections are immutable Sets.
export interface SelectionState { selected: ReadonlySet<string>; /** The tile a shift-range extends from (the last one toggled). */ anchor?: string | undefined }

export const emptySelection = (): SelectionState => ({ selected: new Set() })

/** Ids between `a` and `b` (inclusive) in display order; just `b` when `a` is unknown. */
export function rangeBetween(ids: readonly string[], a: string | undefined, b: string): string[] {
  const j = ids.indexOf(b)
  if (j < 0) return []
  const i = a === undefined ? -1 : ids.indexOf(a)
  if (i < 0) return [b]
  const [lo, hi] = i <= j ? [i, j] : [j, i]
  return ids.slice(lo, hi + 1)
}

export function toggleOne(state: SelectionState, id: string): SelectionState {
  const next = new Set(state.selected)
  if (next.has(id)) next.delete(id); else next.add(id)
  return { selected: next, anchor: id }
}

/** Shift-click: add everything between the anchor and `id` (the anchor itself stays selected). Without an anchor it just selects `id`. */
export function extendTo(state: SelectionState, ids: readonly string[], id: string): SelectionState {
  const next = new Set(state.selected)
  for (const x of rangeBetween(ids, state.anchor, id)) next.add(x)
  return { selected: next, anchor: id }
}

export interface ClickMods { shift?: boolean; meta?: boolean; ctrl?: boolean }
/** A click on a tile's selection target (its checkbox, or the whole tile while selecting). */
export function clickSelect(state: SelectionState, ids: readonly string[], id: string, mods: ClickMods = {}): SelectionState {
  if (mods.shift === true) return extendTo(state, ids, id)
  return toggleOne(state, id)
}

/** Select (or, when every one is already selected, deselect) a group of ids, e.g. a day. */
export function toggleGroup(state: SelectionState, group: readonly string[]): SelectionState {
  const all = group.length > 0 && group.every((id) => state.selected.has(id))
  const next = new Set(state.selected)
  for (const id of group) { if (all) next.delete(id); else next.add(id) }
  return { selected: next, anchor: group[group.length - 1] ?? state.anchor }
}

/** Drop ids that are no longer in the list (deleted, filtered away). */
export function prune(state: SelectionState, ids: ReadonlySet<string>): SelectionState {
  let changed = false
  const next = new Set<string>()
  for (const id of state.selected) { if (ids.has(id)) next.add(id); else changed = true }
  return changed ? { selected: next, anchor: state.anchor !== undefined && ids.has(state.anchor) ? state.anchor : undefined } : state
}

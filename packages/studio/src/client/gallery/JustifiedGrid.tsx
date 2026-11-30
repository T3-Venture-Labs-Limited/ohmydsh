// The virtualised justified grid: day sections (native sticky headers), absolutely placed rows, only the window around the viewport is in the DOM.
// Keyboard: arrows move focus (roving tabindex), Home/End/PageUp/PageDown jump, Enter opens, Space toggles selection.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactElement } from 'react'
import type { AssetRecord } from '../workbench/types.js'
import { IconCheck } from '../page/icons.js'
import { IconMinus } from './icons.js'
import { gt } from './i18n.js'
import {
  GAP, HEADER_HEIGHT, SKELETON_ARS, anchorAt, anchorShift, dayLabel, justifyRows, layoutSections, locate, verticalNeighbour, visibleRows, visibleSections,
  type GridLayout, type Located,
} from './layout.js'
import type { SendTarget } from './send.js'
import { Tile } from './Tile.js'

export interface GridHandle {
  /** Scroll so the tile is fully visible (no-op when it already is) and move focus to it once it is rendered. */
  reveal: (id: string, options?: { focus?: boolean }) => void
  scrollTop: () => number
  scrollToTop: () => void
}

export interface JustifiedGridProps {
  items: readonly AssetRecord[]
  /** Target row height in px (the size slider). */
  target: number
  selected: ReadonlySet<string>
  selecting: boolean
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  now?: number
  onMore: () => void
  onOpen: (asset: AssetRecord) => void
  /** Click on a tile or its checkbox while selecting / with a modifier. */
  onSelect: (asset: AssetRecord, mods: { shift: boolean; meta: boolean }) => void
  onSelectDay: (ids: string[]) => void
  onFav: (asset: AssetRecord) => void
  onQuick: (target: SendTarget, asset: AssetRecord) => void
  /** The tile that holds (or last held) keyboard focus. */
  onFocusId?: (id: string | undefined) => void
  /** Changing this scrolls back to the top (a new query). */
  resetKey: string
  /** Px of tiles kept rendered above and below the viewport (a test seam). */
  overscan?: number
}

const isEditable = (el: EventTarget | null): boolean => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable)

export const JustifiedGrid = forwardRef<GridHandle, JustifiedGridProps>(function JustifiedGrid(props, ref) {
  const { items, target, selected, selecting, loading, loadingMore, hasMore, onMore, onOpen, onSelect, onSelectDay, onFav, onQuick, onFocusId, resetKey, overscan = 700 } = props
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [scrollTop, setScrollTop] = useState(0)
  const [focusId, setFocusId] = useState<string | undefined>()
  const pendingFocus = useRef<string | undefined>(undefined)
  const now = props.now ?? Date.now()

  /* -------- measure -------- */
  const measure = useCallback(() => {
    const el = scroller.current
    const box = content.current
    if (el === null || box === null) return
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(el) : undefined
    const pad = style === undefined ? 0 : (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
    const width = Math.max(0, Math.floor(el.clientWidth - pad))
    const height = el.clientHeight
    setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }))
  }, [])
  useLayoutEffect(() => {
    measure()
    const el = scroller.current
    if (el === null || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => { measure() })
    observer.observe(el)
    return () => { observer.disconnect() }
  }, [measure])

  /* -------- layout -------- */
  const layout: GridLayout = useMemo(() => layoutSections(items, size.width, target, GAP), [items, size.width, target])
  const located = useMemo(() => locate(layout), [layout])
  const skeleton = useMemo(() => {
    const rows = justifyRows(SKELETON_ARS, Math.max(1, size.width), target, GAP)
    return rows.slice(0, 3)
  }, [size.width, target])

  /* -------- scroll -------- */
  // Scroll anchor: the tile at the top of the viewport. A live insert above it (or a re-justify) moves that tile, so the scroller is
  // shifted by the same amount and what the user is looking at stays put. At the very top nothing is anchored: a new item shows up.
  const layoutRef = useRef(layout)
  const anchor = useRef<{ id: string; top: number } | undefined>(undefined)
  const anchorFrom = (el: HTMLElement, from: GridLayout): { id: string; top: number } | undefined => (el.scrollTop > 0 ? anchorAt(from, el.scrollTop + HEADER_HEIGHT) : undefined)
  const onScroll = useCallback(() => {
    const el = scroller.current
    if (el === null) return
    anchor.current = anchorFrom(el, layoutRef.current)
    setScrollTop(el.scrollTop)
  }, [])
  useLayoutEffect(() => {
    const el = scroller.current
    layoutRef.current = layout
    if (el === null) return
    const shift = anchorShift(anchor.current, located)
    if (shift !== 0 && el.scrollTop > 0) { el.scrollTop += shift; setScrollTop(el.scrollTop) }
    anchor.current = anchorFrom(el, layout)
  }, [layout, located])
  useEffect(() => { const el = scroller.current; if (el !== null) { el.scrollTop = 0; setScrollTop(0); anchor.current = undefined } }, [resetKey])

  // Near the end of what is loaded: ask for the next page (also fills a viewport that is taller than the first page).
  useEffect(() => {
    if (!hasMore || loadingMore || loading || size.height === 0) return
    if (scrollTop + size.height > layout.height - size.height * 1.5) onMore()
  }, [hasMore, loadingMore, loading, scrollTop, size.height, layout.height, onMore])

  const ids = useMemo(() => items.map((i) => i.id), [items])

  const scrollInto = useCallback((at: Located): void => {
    const el = scroller.current
    if (el === null) return
    const viewTop = el.scrollTop + HEADER_HEIGHT // the sticky day header covers the top strip
    const viewBottom = el.scrollTop + el.clientHeight
    if (at.top < viewTop) el.scrollTop = Math.max(0, at.top - HEADER_HEIGHT - 8)
    else if (at.top + at.height > viewBottom) el.scrollTop = at.top + at.height - el.clientHeight + 8
    setScrollTop(el.scrollTop)
  }, [])

  const reveal = useCallback((id: string, options: { focus?: boolean } = {}) => {
    const at = located.get(id)
    if (at === undefined) return
    const el = scroller.current
    if (el !== null) {
      const viewTop = el.scrollTop + HEADER_HEIGHT
      const viewBottom = el.scrollTop + el.clientHeight
      // Visible already: keep the scroll position exactly; else centre it.
      if (at.top < viewTop || at.top + at.height > viewBottom) { el.scrollTop = Math.max(0, at.top - (el.clientHeight - at.height) / 2); setScrollTop(el.scrollTop) }
    }
    if (options.focus !== false) { pendingFocus.current = id; setFocusId(id) }
  }, [located])
  useImperativeHandle(ref, () => ({ reveal, scrollTop: () => scroller.current?.scrollTop ?? 0, scrollToTop: () => { const el = scroller.current; if (el !== null) { el.scrollTop = 0; setScrollTop(0) } } }), [reveal])

  // After the move, focus the tile once it is in the DOM.
  useEffect(() => {
    const id = pendingFocus.current
    if (id === undefined) return
    const tile = [...(scroller.current?.querySelectorAll<HTMLElement>('[data-asset-id]') ?? [])].find((el) => el.dataset['assetId'] === id)
    const node = tile?.querySelector<HTMLElement>('[data-tile-open]')
    if (node !== null && node !== undefined) { pendingFocus.current = undefined; node.focus({ preventScroll: true }) }
  })
  useEffect(() => { onFocusId?.(focusId) }, [focusId, onFocusId])

  /* -------- keyboard -------- */
  const move = (id: string | undefined): void => {
    if (id === undefined) return
    const at = located.get(id)
    if (at === undefined) return
    scrollInto(at)
    pendingFocus.current = id
    setFocusId(id)
  }
  const onTileKey = (event: KeyboardEvent<HTMLElement>, asset: AssetRecord): void => {
    if (event.altKey || isEditable(event.target)) return
    const at = located.get(asset.id)
    if (at === undefined) return
    const index = ids.indexOf(asset.id)
    switch (event.key) {
      case 'ArrowRight': event.preventDefault(); if (index < ids.length - 1) move(ids[index + 1]); else if (hasMore) onMore(); break
      case 'ArrowLeft': event.preventDefault(); if (index > 0) move(ids[index - 1]); break
      case 'ArrowDown': {
        event.preventDefault()
        const next = verticalNeighbour(layout, at, 1)
        if (next !== undefined) move(next); else if (hasMore) onMore()
        break
      }
      case 'ArrowUp': event.preventDefault(); move(verticalNeighbour(layout, at, -1)); break
      case 'Home': event.preventDefault(); move(ids[0]); break
      case 'End': event.preventDefault(); move(ids[ids.length - 1]); break
      case 'PageDown': case 'PageUp': {
        event.preventDefault()
        const step = event.key === 'PageDown' ? 1 : -1
        let id = asset.id; let at2: Located | undefined = at
        const stop = (scroller.current?.clientHeight ?? 600) - 80
        const startTop = at.top
        while (at2 !== undefined) {
          const n = verticalNeighbour(layout, at2, step as 1 | -1)
          if (n === undefined) break
          id = n; at2 = located.get(n)
          if (at2 !== undefined && Math.abs(at2.top - startTop) >= stop) break
        }
        move(id)
        break
      }
      case 'Enter': if (!event.metaKey && !event.ctrlKey && !event.shiftKey) { event.preventDefault(); onOpen(asset) } break
      case ' ': event.preventDefault(); onSelect(asset, { shift: event.shiftKey, meta: false }); break
      default: break
    }
  }

  const onTileClick = (asset: AssetRecord, event: MouseEvent): void => {
    if (event.shiftKey || event.metaKey || event.ctrlKey || selecting) { event.preventDefault(); onSelect(asset, { shift: event.shiftKey, meta: event.metaKey || event.ctrlKey }); return }
    onOpen(asset)
  }
  const onCheck = (asset: AssetRecord, event: MouseEvent): void => { onSelect(asset, { shift: event.shiftKey, meta: event.metaKey || event.ctrlKey }) }

  /* -------- window -------- */
  const range = visibleSections(layout, scrollTop, size.height, overscan)
  // The roving tab stop: the focused tile while it is rendered, else the first tile in the window (Tab must always land somewhere visible).
  let firstInWindow: string | undefined
  let focusInWindow = false
  for (let s = range.from; s <= range.to && !focusInWindow; s += 1) {
    const section = layout.sections[s]
    if (section === undefined) break
    const rr0 = visibleRows(section, scrollTop - section.top - HEADER_HEIGHT, size.height, overscan)
    for (let r = rr0.from; r <= rr0.to; r += 1) for (const tile of section.rows[r]!.tiles) { firstInWindow ??= tile.id; if (tile.id === focusId) focusInWindow = true }
  }
  const tabId = focusInWindow ? focusId : firstInWindow
  const nodes: ReactElement[] = []
  const topSpacer = layout.sections.length === 0 || range.to < range.from ? 0 : layout.sections[range.from]!.top
  for (let s = range.from; s <= range.to; s += 1) {
    const section = layout.sections[s]
    if (section === undefined) break
    const rr = visibleRows(section, scrollTop - section.top - HEADER_HEIGHT, size.height, overscan)
    const sectionIds = ids.slice(section.start, section.start + section.count)
    const picked = sectionIds.filter((id) => selected.has(id)).length
    const all = sectionIds.length > 0 && picked === sectionIds.length
    const label = dayLabel(section.key, now, { today: gt('today'), yesterday: gt('yesterday') })
    const isLast = s === layout.sections.length - 1
    nodes.push(
      <section key={section.key} className="svgal-section" style={{ height: section.height }} data-day={section.key} aria-label={label}>
        <div className="svgal-day" style={{ height: HEADER_HEIGHT }}>
          <button type="button" role="checkbox" aria-checked={all ? true : picked > 0 ? 'mixed' : false} aria-label={all ? gt('deselectDay', { day: label }) : gt('selectDay', { day: label })} className="svgal-day-chk" data-on={all ? '' : picked > 0 ? 'mixed' : undefined} onClick={() => { onSelectDay(sectionIds) }}>
            {all ? <IconCheck size={13} /> : picked > 0 ? <IconMinus size={13} /> : null}
          </button>
          <span className="svgal-day-t">{label}</span>
          <span className="svgal-day-n">{isLast && hasMore ? gt('itemsMore', { n: section.count }) : section.count === 1 ? gt('itemN') : gt('itemsN', { n: section.count })}</span>
        </div>
        <div className="svgal-rows" style={{ height: section.rowsHeight }}>
          {section.rows.slice(rr.from, rr.to + 1).map((row) => (
            <div key={row.tiles[0]!.id} className="svgal-row" style={{ top: row.top, height: row.height }}>
              {row.tiles.map((tile) => {
                const asset = items[tile.index]!
                return (
                  <Tile key={asset.id} asset={asset} x={tile.x} w={tile.w} h={row.height} selected={selected.has(asset.id)} selecting={selecting} active={asset.id === tabId}
                    onClick={onTileClick} onCheck={onCheck} onFocusTile={setFocusId} onFav={onFav} onQuick={onQuick} onKeyDown={onTileKey} />
                )
              })}
            </div>
          ))}
        </div>
      </section>,
    )
  }
  const bottomSpacer = range.to < range.from ? 0 : layout.height - (layout.sections[range.to]!.top + layout.sections[range.to]!.height)

  const showSkeleton = loading && items.length === 0
  return (
    <div ref={scroller} className="svgal-scroll" data-gallery-scroll="" onScroll={onScroll} role="region" aria-label={gt('gallery')} aria-busy={loading || loadingMore}>
      <div ref={content} className="svgal-content">
        {showSkeleton && (
          <div className="svgal-skel" role="status" aria-label={gt('loading')}>
            <div className="svgal-skel-head" />
            {skeleton.map((row, r) => (
              <div key={r} className="svgal-skel-row" style={{ height: row.height }}>
                {row.widths.map((w, k) => <span key={k} className="svgal-skel-t" style={{ width: w }} />)}
              </div>
            ))}
          </div>
        )}
        {topSpacer > 0 && <div aria-hidden="true" style={{ height: topSpacer }} />}
        {nodes}
        {bottomSpacer > 0 && <div aria-hidden="true" style={{ height: bottomSpacer }} />}
        {loadingMore && !showSkeleton && (
          <div className="svgal-skel svgal-skel--more" role="status" aria-label={gt('loadingMore')}>
            <div className="svgal-skel-row" style={{ height: skeleton[0]?.height ?? target }}>
              {(skeleton[0]?.widths ?? []).map((w, k) => <span key={k} className="svgal-skel-t" style={{ width: w }} />)}
            </div>
          </div>
        )}
      </div>
    </div>
  )
})

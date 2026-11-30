// The Gallery mode view (registered in page/mode-registry.ts): filter bar, justified virtual grid, select bar, detail overlay.
// Filters live in the page store (setGallery) so they persist; selection, search text and the ⋯ filters are local.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { Button, useKitStyles } from '../../kit/index.js'
import { api } from '../workbench/api.js'
import { toggleFavorite } from '../workbench/gallery-data.js'
import { labelOf, modelsStore, useModels } from '../workbench/live.js'
import { createStore, useStore } from '../workbench/store.js'
import type { AssetRecord } from '../workbench/types.js'
import { IconAlert } from '../page/icons.js'
import type { ModeViewProps } from '../page/mode-registry.js'
import { normalisePath } from '../page/scope-resolve.js'
import { closeDetail, openDetail, setGallery, setMode, useStudio } from '../page/studio-store.js'
import { studioBus } from '../studio-bus.js'
import cssText from './gallery.css?inline'
import { modelsSeen, rememberModels, useGalleryList, useLibraryMeta, useScopes } from './data.js'
import { ConfirmDialog, FilterDialog, NameDialog } from './Dialogs.js'
import { DetailView } from './DetailView.js'
import { FilterBar, type ModelOption } from './FilterBar.js'
import { effectiveScope, filtersToQuery, hasNarrowing, patchGallery, scopeSegmentCounts, type ExtraFilters } from './filters.js'
import { setShowHelpers, useShowHelpers } from './helpers.js'
import { HyperFramesDialog } from './HyperFramesDialog.js'
import { gt } from './i18n.js'
import { AgentImportDialog, LegacyImportDialog, SpendDialog, errorText } from './ImportDialogs.js'
import { IconImageSmall, IconUpload } from './icons.js'
import { JustifiedGrid, type GridHandle } from './JustifiedGrid.js'
import { clickSelect, emptySelection, prune, toggleGroup, type SelectionState } from './selection.js'
import { SelectBar } from './SelectBar.js'
import { sendAssets, type SendTarget } from './send.js'

/** Ref-counted <style> while any Gallery view is mounted. */
let mounted = 0
let tag: HTMLStyleElement | undefined
function useGalleryStyles(): void {
  useKitStyles()
  useEffect(() => {
    if (mounted++ === 0) { tag = document.createElement('style'); tag.dataset['plugin'] = 'dsh-studio-gallery'; tag.textContent = cssText; document.head.appendChild(tag) }
    return () => { if (--mounted === 0) { tag?.remove(); tag = undefined } }
  }, [])
}

/** The workspace pinned from a detail card ("Filter"): survives leaving and re-entering the Gallery, not a reload. */
interface LocalFilters { tag: string; collection: string; noSession: boolean; pin: { root: string; title: string } | undefined }
export const localFilters = createStore<LocalFilters>({ tag: '', collection: '', noSession: false, pin: undefined })

const isTyping = (el: EventTarget | null): boolean => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable)
const overlayOpen = (): boolean => document.querySelector('[role="dialog"][aria-modal="true"], .dk-popover') !== null

interface Toast { id: number; message: string; tone: 'ok' | 'err' }

export function GalleryView({ scope }: ModeViewProps): ReactElement {
  useGalleryStyles()
  const filters = useStudio((s) => s.gallery)
  const detail = useStudio((s) => s.detail)
  const local = useStore(localFilters, (s) => s)
  const models = useModels()
  const meta = useLibraryMeta()
  const grid = useRef<GridHandle>(null)
  const search = useRef<HTMLInputElement>(null)
  const dropDepth = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)

  /* -------- query + data -------- */
  const extra: ExtraFilters = useMemo(() => ({
    ...(local.tag === '' ? {} : { tag: local.tag }), ...(local.collection === '' ? {} : { collection: local.collection }),
    ...(local.noSession ? { noSession: true } : {}), ...(local.pin === undefined ? {} : { pinWorkspace: local.pin }),
  }), [local])
  const query = useMemo(() => filtersToQuery(filters, scope, extra), [filters, scope, extra])
  const showHelpers = useShowHelpers(local.tag)
  const list = useGalleryList(query, true, !showHelpers)
  const scopes = useScopes(scope.sessionId ?? '', !showHelpers)
  const counts = useMemo(() => scopeSegmentCounts(scopes, scope), [scopes, scope])
  const ids = useMemo(() => list.items.map((i) => i.id), [list.items])
  const resetKey = JSON.stringify([query, showHelpers])

  rememberModels(list.items)
  const modelOptions: ModelOption[] = useMemo(() => {
    const seen = new Set([...modelsSeen(), ...(filters.model === undefined ? [] : [filters.model])])
    const here: ModelOption[] = [...seen].map((id) => ({ value: id, label: labelOf(id), group: gt('modelsHere') }))
    const rest: ModelOption[] = models.models.filter((m) => !seen.has(m.id)).map((m) => ({ value: m.id, label: m.label, group: gt('modelsAll') }))
    return [...here.sort((a, b) => a.label.localeCompare(b.label)), ...rest]
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [models.models, filters.model, list.items])

  /* -------- toasts -------- */
  const [toasts, setToasts] = useState<Toast[]>([])
  const nextToast = useRef(1)
  const toast = useCallback((message: string, tone: 'ok' | 'err' = 'ok') => {
    const id = nextToast.current++
    setToasts((prev) => [...prev, { id, message, tone }])
    setTimeout(() => { setToasts((prev) => prev.filter((t) => t.id !== id)) }, tone === 'err' ? 6000 : 2600)
  }, [])

  /* -------- selection -------- */
  const [sel, setSel] = useState<SelectionState>(emptySelection)
  const [selectMode, setSelectMode] = useState(false)
  const selecting = selectMode || sel.selected.size > 0
  useEffect(() => { setSel((s) => prune(s, new Set(ids))) }, [ids])
  const clearSelection = useCallback(() => { setSel(emptySelection()); setSelectMode(false) }, [])
  const onSelect = useCallback((asset: AssetRecord, mods: { shift: boolean; meta: boolean }) => { setSel((s) => clickSelect(s, ids, asset.id, mods)) }, [ids])
  const onSelectDay = useCallback((group: string[]) => { setSel((s) => toggleGroup(s, group)) }, [])
  const selectedAssets = useMemo(() => list.items.filter((i) => sel.selected.has(i.id)), [list.items, sel.selected])

  /* -------- dialogs + busy -------- */
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [nameDialog, setNameDialog] = useState<'tag' | 'collection' | undefined>()
  const [filterDialog, setFilterDialog] = useState<'tag' | 'collection' | undefined>()
  const [spendOpen, setSpendOpen] = useState(false)
  const [agentOpen, setAgentOpen] = useState(false)
  const [legacyOpen, setLegacyOpen] = useState(false)
  const [hfClips, setHfClips] = useState<string[] | undefined>()
  const [dragging, setDragging] = useState(false)

  // "Open in HyperFrames" intents from elsewhere (tool cards): the bus keeps them pending until a view subscribes.
  useEffect(() => studioBus.subscribe((intent) => { if (intent.tab === 'video') setHfClips(intent.assetIds ?? []) }), [])

  const refreshAll = useCallback(() => { meta.refresh(); list.reload() }, [meta, list])

  /* -------- actions -------- */
  const zip = async (): Promise<void> => {
    if (selectedAssets.length === 0) return
    setBusy(true)
    try {
      const blob = await api.zipBlob([...sel.selected])
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = `studio-${String(sel.selected.size)}-assets.zip`; document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => { URL.revokeObjectURL(url) }, 10_000)
      toast(gt('zipDone'))
    } catch (e) { toast(e instanceof Error && e.message !== '' ? e.message : gt('zipFailed'), 'err') } finally { setBusy(false) }
  }
  const deleteSelected = async (): Promise<void> => {
    const gone = [...sel.selected]
    setDeleting(true)
    try {
      await Promise.all(gone.map((id) => api.deleteAsset(id)))
      list.remove(gone); clearSelection(); setConfirmDelete(false); meta.refresh(); toast(gt('deleted', { n: gone.length }))
    } catch (e) { toast(errorText(e), 'err') } finally { setDeleting(false) }
  }
  const addToCollection = async (collectionId: string): Promise<void> => {
    try { await Promise.all([...sel.selected].map((id) => api.toggleCollection(id, { add: collectionId }))); toast(gt('added')); meta.refresh() } catch (e) { toast(errorText(e), 'err') }
  }
  const createCollection = async (name: string): Promise<void> => {
    try {
      const made = await api.createCollection(name)
      await Promise.all([...sel.selected].map((id) => api.toggleCollection(id, { add: made.id })))
      setNameDialog(undefined); toast(gt('collectionCreated')); meta.refresh()
    } catch (e) { toast(errorText(e), 'err') }
  }
  const tagSelected = async (name: string): Promise<void> => {
    try { await Promise.all([...sel.selected].map((id) => api.tag(id, { add: [name.toLowerCase()] }))); setNameDialog(undefined); toast(gt('tagged')); meta.refresh(); list.reload() } catch (e) { toast(errorText(e), 'err') }
  }
  const favouriteSelected = (): void => { for (const asset of selectedAssets) if (!asset.favorite) void toggleFavorite(asset, list.update) }
  const importFiles = async (files: FileList | File[]): Promise<void> => {
    const picked = [...files].filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'))
    if (picked.length === 0) return
    toast(gt('importing'))
    try { for (const file of picked) await api.importFile(file, { title: file.name.replace(/\.[^.]+$/, '') }); toast(gt('importedN', { n: picked.length })) } catch (e) { toast(errorText(e), 'err') } finally { refreshAll() }
  }

  const onQuick = useCallback((target: SendTarget, asset: AssetRecord) => { sendAssets(target, [asset]) }, [])
  const onFav = useCallback((asset: AssetRecord) => { void toggleFavorite(asset, list.update) }, [list.update])
  const onOpen = useCallback((asset: AssetRecord) => { openDetail(asset.id) }, [])

  const onFilterWorkspace = useCallback((root: string, title: string) => {
    if (scope.workspaceRoot !== undefined && normalisePath(scope.workspaceRoot) === normalisePath(root)) { localFilters.set((s) => ({ ...s, pin: undefined })); setGallery({ scope: 'workspace' }) }
    else { localFilters.set((s) => ({ ...s, pin: { root, title } })); setGallery({ scope: 'all' }) }
    closeDetail()
  }, [scope.workspaceRoot])

  const onExtra = useCallback((patch: Partial<ExtraFilters> | 'clear-pin') => {
    if (patch === 'clear-pin') { localFilters.set((s) => ({ ...s, pin: undefined })); return }
    localFilters.set((s) => ({ ...s, ...(patch.tag === undefined ? {} : { tag: patch.tag }), ...(patch.collection === undefined ? {} : { collection: patch.collection }), ...(patch.noSession === undefined ? {} : { noSession: patch.noSession }) }))
  }, [])

  const showAllSessions = (): void => { setGallery({ scope: 'all' }); localFilters.set((s) => ({ ...s, pin: undefined })) }
  const clearFilters = (): void => {
    patchGallery({ kind: undefined, favorite: undefined, model: undefined, q: undefined })
    localFilters.set((s) => ({ ...s, tag: '', collection: '', noSession: false }))
  }

  /* -------- keyboard: Esc clears, Delete deletes, / searches -------- */
  useEffect(() => {
    if (detail !== undefined) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || overlayOpen()) return
      if (event.key === '/' && !isTyping(event.target)) { event.preventDefault(); search.current?.focus(); return }
      if (isTyping(event.target)) return
      if (event.key === 'Escape' && selecting) { event.preventDefault(); clearSelection() }
      else if ((event.key === 'Delete' || event.key === 'Backspace') && sel.selected.size > 0) { event.preventDefault(); setConfirmDelete(true) }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey) }
  }, [detail, selecting, sel.selected.size, clearSelection])

  /* -------- detail <-> grid focus -------- */
  const lastDetail = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (detail !== undefined) { lastDetail.current = detail.assetId; return }
    const id = lastDetail.current
    lastDetail.current = undefined
    if (id !== undefined) requestAnimationFrame(() => { grid.current?.reveal(id, { focus: true }) })
  }, [detail])
  const gridWrap = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = gridWrap.current as (HTMLDivElement & { inert?: boolean }) | null; if (el !== null) el.inert = detail !== undefined }, [detail])

  /* -------- drop to import -------- */
  const hasFiles = (event: React.DragEvent): boolean => [...event.dataTransfer.types].includes('Files')

  /* -------- render -------- */
  const narrowing = hasNarrowing(query)
  const shown = effectiveScope(filters.scope, scope)
  const empty = !list.loading && list.error === undefined && list.items.length === 0
  const emptyKind = narrowing ? 'matches' : local.pin !== undefined ? 'pinned' : local.noSession ? 'matches' : shown === 'session' ? 'session' : shown === 'workspace' ? 'workspace' : 'all'
  const emptyText: Record<string, [string, string | undefined]> = {
    matches: [gt('emptyMatches'), gt('emptyMatchesHint')], pinned: [gt('emptyPinned', { name: local.pin?.title ?? '' }), undefined],
    session: [gt('emptySession'), gt('emptySessionHint')], workspace: [gt('emptyWorkspace'), gt('emptyWorkspaceHint')], all: [gt('emptyAll'), gt('emptyAllHint')],
  }

  return (
    <div
      className="svgal"
      data-studio-gallery=""
      data-selecting={selecting ? '' : undefined}
      onDragEnter={(event) => { if (hasFiles(event)) { dropDepth.current += 1; setDragging(true) } }}
      onDragOver={(event) => { if (hasFiles(event)) event.preventDefault() }}
      onDragLeave={(event) => { if (hasFiles(event)) { dropDepth.current = Math.max(0, dropDepth.current - 1); if (dropDepth.current === 0) setDragging(false) } }}
      onDrop={(event) => { dropDepth.current = 0; setDragging(false); if (event.dataTransfer.files.length > 0) { event.preventDefault(); void importFiles(event.dataTransfer.files) } }}
    >
      <div ref={gridWrap} className="svgal-main-col">
        <FilterBar
          ref={search}
          filters={filters}
          scope={scope}
          counts={counts}
          extra={extra}
          collectionName={meta.collections.find((c) => c.id === local.collection)?.name}
          models={modelOptions}
          selecting={selecting}
          showHelpers={showHelpers}
          onToggleHelpers={() => { setShowHelpers(!showHelpers) }}
          stats={meta.stats}
          onFilters={patchGallery}
          onExtra={onExtra}
          onToggleSelect={() => { if (selecting) clearSelection(); else setSelectMode(true) }}
          onMenu={(id) => {
            if (id === 'tag' || id === 'collection') setFilterDialog(id)
            else if (id === 'import-files') fileInput.current?.click()
            else if (id === 'import-agent') setAgentOpen(true)
            else if (id === 'import-legacy') setLegacyOpen(true)
            else setSpendOpen(true)
          }}
        />
        <div className="svgal-body">
          {list.error !== undefined && list.items.length === 0 ? (
            <div className="svgal-empty" role="alert" data-gallery-error="">
              <span className="svgal-empty-ic is-bad"><IconAlert size={22} /></span>
              <h2>{gt('errorTitle')}</h2>
              <p>{list.error}</p>
              <Button variant="outline" onClick={list.reload}>{gt('retry')}</Button>
            </div>
          ) : empty ? (
            <div className="svgal-empty" data-gallery-empty={emptyKind}>
              <span className="svgal-empty-ic"><IconImageSmall size={22} /></span>
              <h2>{emptyText[emptyKind]![0]}</h2>
              {emptyText[emptyKind]![1] !== undefined && <p>{emptyText[emptyKind]![1]}</p>}
              <div className="svgal-empty-acts">
                {(emptyKind === 'session' || emptyKind === 'workspace' || emptyKind === 'pinned') && <Button variant="outline" onClick={showAllSessions} data-gallery-show-all="">{gt('showAllSessions')}</Button>}
                {emptyKind === 'matches' && <Button variant="outline" onClick={clearFilters}>{gt('clearFilters')}</Button>}
                {emptyKind === 'all' && <Button variant="primary" onClick={() => { setMode('image') }}>{gt('createSomething')}</Button>}
                {emptyKind === 'all' && <Button variant="outline" icon={<IconUpload size={15} />} onClick={() => { fileInput.current?.click() }}>{gt('importFiles').replace('…', '')}</Button>}
              </div>
            </div>
          ) : (
            <>
              {list.error !== undefined && <p className="svgal-banner" role="alert">{list.error} <button type="button" className="svgal-link" onClick={list.reload}>{gt('retry')}</button></p>}
              <JustifiedGrid
                ref={grid}
                items={list.items}
                target={filters.size}
                selected={sel.selected}
                selecting={selecting}
                loading={list.loading}
                loadingMore={list.loadingMore}
                hasMore={list.hasMore}
                onMore={list.more}
                onOpen={onOpen}
                onSelect={onSelect}
                onSelectDay={onSelectDay}
                onFav={onFav}
                onQuick={onQuick}
                resetKey={resetKey}
              />
            </>
          )}
          {selecting && sel.selected.size > 0 && (
            <SelectBar
              count={sel.selected.size}
              busy={busy}
              collections={meta.collections}
              onZip={() => { void zip() }}
              onSend={(target) => { sendAssets(target, selectedAssets) }}
              onHyperFrames={() => { setHfClips([...sel.selected]) }}
              onCollection={(id) => { if (id === 'new') setNameDialog('collection'); else void addToCollection(id) }}
              onMore={(id) => { if (id === 'tag') setNameDialog('tag'); else favouriteSelected() }}
              onDelete={() => { setConfirmDelete(true) }}
              onClear={clearSelection}
            />
          )}
        </div>
      </div>

      {detail !== undefined && (
        <DetailView
          assetId={detail.assetId}
          ids={ids}
          total={list.total}
          hasMore={list.hasMore}
          onMore={list.more}
          list={list}
          collections={meta.collections}
          onMeta={() => { meta.refresh() }}
          scope={scope}
          onFilterWorkspace={onFilterWorkspace}
          onHyperFrames={setHfClips}
          toast={toast}
        />
      )}

      <div className="svgal-dropzone" data-on={dragging ? '' : undefined} aria-hidden={!dragging}>{gt('dropToImport')}</div>
      {toasts.length > 0 && <div className="svgal-toasts" role="status" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`svgal-toast${t.tone === 'err' ? ' is-err' : ''}`}>{t.message}</div>)}</div>}
      <input ref={fileInput} type="file" accept="image/*,video/*" multiple hidden onChange={(event) => { if (event.target.files !== null) void importFiles(event.target.files); event.target.value = '' }} />

      <ConfirmDialog open={confirmDelete} title={gt('confirmDeleteTitle', { n: sel.selected.size })} body={gt('confirmDeleteBody')} busy={deleting} onConfirm={() => { void deleteSelected() }} onClose={() => { setConfirmDelete(false) }} />
      <NameDialog open={nameDialog === 'collection'} title={gt('newCollection')} label={gt('collectionName')} submitLabel={gt('create')} onSubmit={(name) => { void createCollection(name) }} onClose={() => { setNameDialog(undefined) }} />
      <NameDialog open={nameDialog === 'tag'} title={gt('addTag')} label={gt('tagName')} submitLabel={gt('addTag').replace('…', '')} onSubmit={(name) => { void tagSelected(name) }} onClose={() => { setNameDialog(undefined) }} />
      <FilterDialog open={filterDialog !== undefined} kind={filterDialog ?? 'tag'} tags={meta.tags} collections={meta.collections} tag={local.tag} collection={local.collection}
        onApply={(patch) => { onExtra(patch); setFilterDialog(undefined) }} onClose={() => { setFilterDialog(undefined) }} />
      <SpendDialog open={spendOpen} onClose={() => { setSpendOpen(false) }} />
      <AgentImportDialog open={agentOpen} onClose={() => { setAgentOpen(false) }} onDone={refreshAll} />
      <LegacyImportDialog open={legacyOpen} onClose={() => { setLegacyOpen(false) }} onDone={refreshAll} />
      <HyperFramesDialog clipIds={hfClips} onClose={() => { setHfClips(undefined) }} toast={toast} />
    </div>
  )
}
void modelsStore

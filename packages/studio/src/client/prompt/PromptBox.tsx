// PromptBox: the Studio prompt box. Same shell as DSH's chat composer (card with data-composer-card), capability-driven chips, attachment tiles,
// estimate + send. Reads and writes `drafts[mode]` in the studio store and, on send, POSTs /jobs and points the stage at the new job.
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { AutoTextarea, Menu, useKitStyles } from '../../kit/index.js'
import { getState, setStage, updateDraft, useStudio, type MakeMode, type ModeDraft } from '../page/studio-store.js'
import { api } from '../workbench/api.js'
import { cacheAssets } from '../workbench/gallery-data.js'
import { upsertJob, useModels } from '../workbench/live.js'
import type { AssetRecord, ParamValue } from '../workbench/types.js'
import { errorText } from '../workbench/ui.js'
import { AttachmentTiles, DRAG_MIME, hasDroppable, type TileHandlers } from './AttachmentTiles.js'
import { ChipRow } from './ChipRow.js'
import { IconImagePlus, IconPlus, IconSend, IconSpinner } from './icons.js'
import { useAssetLookup, useEstimate } from './hooks.js'
import { prt } from './i18n.js'
import { blockerFor, blockerText, buildBody, composePrompt, editModeOf, estimateTotal, firstOpenSlot, idsOf, neededCapabilities, PLACEHOLDER, pruneParams, requestParams, resolveMode, slotAssetIds, slotsFor, withSlotAssets, withoutAsset, type SlotSpec } from './logic.js'
import { candidateModels, defaultModel, isSubscription, pickerEntries, formatUsd, providerName } from './models.js'
import { UI, aspectValues, type EditMode } from './params.js'
import { openStudioSettings } from './settings.js'
import { SlotPicker } from './SlotPicker.js'
import cssText from './prompt.css?inline'

/** Ref-counted <style> while any prompt box is mounted (popovers render in <body>, so the sheet is global, not scoped to the box). */
let mounted = 0
let tag: HTMLStyleElement | undefined
function usePromptStyles(): void {
  useEffect(() => {
    if (mounted++ === 0) { tag = document.createElement('style'); tag.dataset.plugin = 'dsh-studio-prompt'; tag.textContent = cssText; document.head.appendChild(tag) }
    return () => { if (--mounted === 0) { tag?.remove(); tag = undefined } }
  }, [])
}

/** Last model chosen per `mode:op` (kept while the page lives; the draft keeps it across reloads). */
const remembered: Record<string, string> = {}

export interface PromptBoxProps {
  mode: MakeMode
  /** `hero`: centred in an empty state (taller text area, key hint under the card). `docked`: at the bottom of a stage. */
  variant?: 'hero' | 'docked'
  placeholder?: string
}

const isEditable = (el: Element | null): boolean => el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
const kindOfFile = (file: File): 'image' | 'video' | undefined => (file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : undefined)

export function PromptBox({ mode, variant = 'docked', placeholder }: PromptBoxProps) {
  useKitStyles()
  usePromptStyles()
  const draft = useStudio((s) => s.drafts[mode])
  const scope = useStudio((s) => s.scope)
  const { models, status, configured } = useModels()
  const lookup = useAssetLookup(draft.inputs.map((i) => i.assetId))
  const text = useRef<HTMLTextAreaElement>(null)
  const plusRef = useRef<HTMLButtonElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [picker, setPicker] = useState<{ slotId: string; anchor: HTMLElement } | undefined>()
  const [uploading, setUploading] = useState<string | undefined>()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [dragging, setDragging] = useState(false)

  const { op, kind } = resolveMode(mode, draft, lookup)
  const has = { refs: idsOf(draft, 'reference').length > 0, start: idsOf(draft, 'startFrame').length > 0, end: idsOf(draft, 'endFrame').length > 0 }
  const needed = neededCapabilities(kind, op, has)
  const candidates = useMemo(() => candidateModels(models, kind, needed), [models, kind, needed.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const entries = useMemo(() => pickerEntries(candidates, configured), [candidates, configured])
  const model = candidates.find((m) => m.id === draft.modelId)
  const key = `${mode}:${op}`

  // Keep the draft's op in step with what the inputs make the mode run (other views read `draft.op`).
  useEffect(() => { if (draft.op !== op) updateDraft(mode, { op }) }, [mode, op, draft.op])

  const pickModel = useCallback((next: { id: string }) => {
    const target = candidates.find((m) => m.id === next.id)
    if (target === undefined) return
    remembered[key] = target.id
    const current = getState().drafts[mode]
    updateDraft(mode, { modelId: target.id, params: pruneParams(current.params, target.params) })
  }, [candidates, key, mode])

  // Choose a valid model once the catalogue is in, and again when the mode/op/inputs make the current one invalid.
  useEffect(() => {
    if (status !== 'ready' || model !== undefined) return
    const next = defaultModel(candidates, configured, remembered[key] ?? draft.modelId)
    if (next !== undefined && next.id !== draft.modelId) pickModel(next)
  }, [status, model, candidates, configured, key, draft.modelId, pickModel])
  useEffect(() => { if (model !== undefined) remembered[key] = model.id }, [model, key])

  const slots = useMemo(() => slotsFor(mode, op, model, draft), [mode, op, model, draft])
  const prompt = composePrompt(draft, mode)
  const blocker = blockerFor({ op, model, configured, slots, draft, prompt })

  /* ---- estimate ---- */
  const body = useMemo(() => {
    if (model === undefined) return undefined
    const full = buildBody({ mode, op, kind, model, draft }, { withSession: false })
    const { prompt: _p, negativePrompt: _n, ...rest } = full
    return rest
  }, [mode, op, kind, model, draft])
  const { estimate, pending } = useEstimate(body)
  const modelParams = useMemo(() => (model === undefined ? {} : requestParams(model.params, draft.params)), [model, draft.params])
  const perRun = estimate?.estimateUsd
  const total = estimateTotal(model, modelParams, perRun)
  const issues = (estimate?.issues ?? []).filter((i) => !i.path.startsWith('provider') && !i.path.startsWith('prompt') && !i.path.startsWith('inputs') && i.path !== 'modelId')
  const keyMissing = model !== undefined && (configured[model.provider] === false || estimate?.configured === false)
  const canSend = blocker === undefined && !submitting && issues.length === 0 && uploading === undefined

  /* ---- inputs ---- */
  const setInputs = (inputs: ModeDraft['inputs']): void => { updateDraft(mode, { inputs }) }
  const attach = useCallback((slot: SlotSpec, assets: readonly AssetRecord[]): void => {
    cacheAssets(assets)
    const current = getState().drafts[mode]
    updateDraft(mode, { inputs: withSlotAssets(current, slot, assets) })
  }, [mode])
  const upload = useCallback(async (slot: SlotSpec, files: File[]): Promise<void> => {
    const usable = files.filter((f) => { const k = kindOfFile(f); return k !== undefined && (slot.accepts === 'media' || slot.accepts === k) })
    if (usable.length === 0) { setError(prt('wrongKind', { kind: prt(slot.accepts === 'image' ? 'kindImage' : slot.accepts === 'video' ? 'kindVideo' : 'kindMedia') })); return }
    const room = slot.multiple ? Math.max(0, slot.max - slotAssetIds(slot, getState().drafts[mode]).length) : 1
    setUploading(slot.id); setError(undefined)
    try {
      const made: AssetRecord[] = []
      for (const file of usable.slice(0, Math.max(1, room))) made.push(await api.importFile(file, { title: file.name.replace(/\.[^.]+$/, '') }))
      attach(slot, made)
    } catch (e) { setError(`${prt('uploadFailed')}: ${errorText(e)}`) } finally { setUploading(undefined) }
  }, [attach, mode])
  const attachById = useCallback(async (slot: SlotSpec, id: string): Promise<void> => {
    try { attach(slot, [(await api.asset(id)).asset]) } catch (e) { setError(errorText(e)) }
  }, [attach])
  /** A loose file or dragged asset: the first slot that takes it. */
  const ingestFiles = useCallback((files: File[]): void => {
    const current = getState().drafts[mode]
    const list = slotsFor(mode, op, model, current)
    for (const file of files) {
      const k = kindOfFile(file)
      if (k === undefined) continue
      const slot = firstOpenSlot(list, current, { kind: k })
      if (slot !== undefined) { void upload(slot, files.filter((f) => kindOfFile(f) === k)); return }
    }
    const refusal = list.find((s) => s.disabled !== undefined)
    setError(refusal?.disabled !== undefined ? prt(refusal.disabled) : prt('attachNone'))
  }, [mode, op, model, upload])

  const handlers: TileHandlers = {
    onOpen: (slot, anchor) => { setPicker({ slotId: slot.id, anchor }) },
    onRemove: (slot, assetId) => { setInputs(withoutAsset(getState().drafts[mode], slot, assetId)) },
    onFiles: (slot, files) => { void upload(slot, files) },
    onAssetId: (slot, id) => { void attachById(slot, id) },
  }
  const pickerSlot = picker === undefined ? undefined : slots.find((s) => s.id === picker.slotId)

  const pasteFromClipboard = async (slot: SlotSpec): Promise<void> => {
    try {
      const items = await navigator.clipboard.read()
      const files: File[] = []
      for (const item of items) for (const type of item.types) if (type.startsWith('image/') || type.startsWith('video/')) files.push(new File([await item.getType(type)], `pasted.${type.split('/')[1] ?? 'png'}`, { type }))
      if (files.length === 0) { setError(prt('pickPasteEmpty', { kind: prt(slot.accepts === 'video' ? 'kindVideo' : 'kindImage') })); return }
      setPicker(undefined); await upload(slot, files)
    } catch { setError(prt('pickPasteDenied')) }
  }

  /* ---- params ---- */
  const setParams = (patch: Record<string, ParamValue | undefined>): void => {
    const next = { ...getState().drafts[mode].params }
    for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete next[k]; else next[k] = v }
    updateDraft(mode, { params: next })
  }
  const setParam = (k: string, v: ParamValue | undefined): void => { setParams({ [k]: v }) }
  const onEditMode = (m: EditMode): void => { updateDraft(mode, { op: m === 'edit' ? 'edit' : 'inpaint', params: { ...getState().drafts[mode].params, [UI.editMode]: m } }) }
  const onStyle = (style: { id: string; aspect?: string } | undefined): void => {
    const patch: Record<string, ParamValue | undefined> = { [UI.styleId]: style?.id }
    const ratios = model === undefined ? undefined : aspectValues(model.params)
    if (style?.aspect !== undefined && ratios?.includes(style.aspect) === true) patch['aspect_ratio'] = style.aspect
    setParams(patch)
  }

  /* ---- submit ---- */
  const submit = async (): Promise<void> => {
    if (!canSend || model === undefined) return
    setSubmitting(true); setError(undefined)
    try {
      const current = getState()
      const { job } = await api.submit(buildBody({ mode, op, kind, model, draft: current.drafts[mode], scope: current.scope }, { withSession: true }))
      upsertJob(job)
      setStage(mode, { jobIds: [job.id], assetIds: [] })
      text.current?.focus()
    } catch (e) { setError(`${prt('submitFailed')}: ${errorText(e)}`) } finally { setSubmitting(false) }
  }

  /* ---- keyboard: "/" focuses the prompt when nothing else has focus ---- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || isEditable(document.activeElement) || document.querySelector('.dk-popover, [role="dialog"][aria-modal="true"]') !== null) return
      e.preventDefault(); text.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey) }
  }, [])

  /* ---- card-level drops (files anywhere on the card, assets dragged from the recent rail) ---- */
  const onCardDragOver = (e: DragEvent): void => { if (hasDroppable(e.dataTransfer.types)) { e.preventDefault(); setDragging(true) } }
  const onCardDrop = (e: DragEvent): void => {
    setDragging(false)
    if (e.defaultPrevented) return
    const id = e.dataTransfer.getData(DRAG_MIME)
    if (id !== '') {
      e.preventDefault()
      void (async () => {
        try {
          const asset = (await api.asset(id)).asset
          const slot = firstOpenSlot(slotsFor(mode, op, model, getState().drafts[mode]), getState().drafts[mode], asset)
          if (slot === undefined) setError(prt('attachNone')); else attach(slot, [asset])
        } catch (err) { setError(errorText(err)) }
      })()
    } else if (e.dataTransfer.files.length > 0) { e.preventDefault(); ingestFiles([...e.dataTransfer.files]) }
  }

  /* ---- the + menu: one eligible slot opens its picker, several offer a choice ---- */
  const eligible = slots.filter((s) => s.id !== 'mask' && s.disabled === undefined && slotAssetIds(s, draft).length < s.max)
  const refSlot = slots.find((s) => s.id === 'reference')
  const plusButton = (
    <button ref={plusRef} type="button" className="svp-plus" aria-label={prt('attachAria')} title={eligible.length === 0 ? prt('attachNone') : prt('attach')} disabled={eligible.length === 0}
      onClick={eligible.length === 1 ? () => { setPicker({ slotId: eligible[0]!.id, anchor: plusRef.current! }) } : undefined}>
      <IconPlus size={16} />
    </button>
  )
  const plus = eligible.length > 1
    ? <Menu label={prt('attach')} side="top" items={eligible.map((s) => ({ id: s.id, label: prt('addTile', { slot: prt(s.label).toLowerCase() }), icon: <IconImagePlus size={16} /> }))} onSelect={(id) => { setPicker({ slotId: id, anchor: plusRef.current! }) }}>{plusButton}</Menu>
    : plusButton

  /* ---- cost chip ---- */
  const costLabel = ((): { kind: 'button' | 'text'; text: string } | undefined => {
    if (model === undefined) return undefined
    if (keyMissing) return { kind: 'button', text: isSubscription(model.provider) ? prt('costSignIn') : prt('costAddKey') }
    if (isSubscription(model.provider)) return { kind: 'text', text: prt('costIncluded') }
    if (total !== undefined) return { kind: 'text', text: `≈ ${formatUsd(total)}` }
    return pending ? { kind: 'text', text: prt('costEstimating') } : undefined
  })()

  const hints: { tone: 'error' | 'warn' | 'info'; text: string }[] = []
  if (error !== undefined) hints.push({ tone: 'error', text: error })
  if (blocker !== undefined && blocker.kind !== 'prompt' && !(blocker.kind === 'key')) hints.push({ tone: 'info', text: blocker.kind === 'model' && status === 'ready' ? prt('modelEmpty') : blockerText(blocker) })
  if (issues.length > 0) hints.push({ tone: 'warn', text: issues.slice(0, 2).map((i) => i.message).join(' · ') })
  if (keyMissing && model !== undefined) hints.push({ tone: 'warn', text: prt(isSubscription(model.provider) ? 'needSignIn' : 'needKey', { provider: providerName(model.provider) }) })

  const pickerUploadFor = useRef<SlotSpec | undefined>(undefined)

  return (
    <div className="svp" data-variant={variant} data-prompt-box="" data-mode={mode}>
      <div className="svp-card" data-composer-card="" data-studio-prompt="" data-dragging={dragging ? '' : undefined}
        onDragOver={onCardDragOver} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false) }} onDrop={onCardDrop}>
        <AttachmentTiles slots={slots} draft={draft} lookup={lookup} busySlot={uploading} handlers={handlers} />
        <AutoTextarea ref={text} className="svp-input" value={draft.prompt} rows={1} aria-label={prt('promptAria')} placeholder={placeholder ?? prt(PLACEHOLDER[mode])}
          onValueChange={(value) => { updateDraft(mode, { prompt: value }) }} onSubmit={() => { void submit() }}
          onPasteFiles={(files) => { ingestFiles(files) }} onDropFiles={(files) => { ingestFiles(files) }} />
        {hints.length > 0 && (
          <div className="svp-hints">
            {hints.map((h) => <div key={h.text} className="svp-hint" data-tone={h.tone === 'info' ? undefined : h.tone} role={h.tone === 'error' ? 'alert' : undefined}>{h.text}</div>)}
          </div>
        )}
        <div className="svp-row">
          <div className="svp-tools">
            {plus}
            <div className="svp-chips" role="toolbar" aria-label={prt('chips')} onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); text.current?.focus() } }}>
              <ChipRow mode={mode} op={op} model={model} draft={draft} entries={entries}
                reference={mode === 'image' && refSlot !== undefined ? { count: slotAssetIds(refSlot, draft).length, disabledReason: refSlot.disabled === undefined ? undefined : prt(refSlot.disabled) } : undefined}
                onPickModel={pickModel} onParam={setParam} onEditMode={onEditMode} onStyle={onStyle}
                onOpenReference={(anchor) => { if (refSlot !== undefined) setPicker({ slotId: refSlot.id, anchor }) }} />
            </div>
          </div>
          <div className="svp-trailing">
            {costLabel !== undefined && (costLabel.kind === 'button'
              ? <button type="button" className="svp-cost" onClick={() => { openStudioSettings() }}>{costLabel.text}</button>
              : <span className="svp-cost" aria-live="polite" data-cost="">{costLabel.text}</span>)}
            <button type="button" className="svp-send" aria-label={submitting ? prt('sendBusy') : prt('sendAria')} title={submitting ? prt('sendBusy') : prt('send')} disabled={!canSend} aria-busy={submitting || undefined} data-send=""
              onClick={() => { void submit() }}>
              {submitting ? <IconSpinner size={16} /> : <IconSend size={18} />}
            </button>
          </div>
        </div>
      </div>
      {variant === 'hero' && <div className="svp-hint-line"><span><kbd>Enter</kbd> {prt('send').toLowerCase()}</span><span><kbd>Shift</kbd> + <kbd>Enter</kbd> new line</span></div>}
      <input ref={fileInput} type="file" hidden tabIndex={-1} aria-hidden="true" multiple accept="image/*,video/*"
        onChange={(e) => { const files = e.target.files === null ? [] : [...e.target.files]; e.target.value = ''; const slot = pickerUploadFor.current; if (slot !== undefined && files.length > 0) void upload(slot, files) }} />
      {picker !== undefined && pickerSlot !== undefined && (
        <SlotPicker slot={pickerSlot} anchor={picker.anchor} draft={draft} sessionId={scope.source !== 'none' ? scope.sessionId : undefined}
          onClose={() => { setPicker(undefined) }}
          onUpload={() => { pickerUploadFor.current = pickerSlot; fileInput.current?.click(); setPicker(undefined) }}
          onPaste={() => { void pasteFromClipboard(pickerSlot) }}
          onPick={(asset) => { attach(pickerSlot, [asset]); if (!pickerSlot.multiple || slotAssetIds(pickerSlot, getState().drafts[mode]).length >= pickerSlot.max) setPicker(undefined) }} />
      )}
    </div>
  )
}

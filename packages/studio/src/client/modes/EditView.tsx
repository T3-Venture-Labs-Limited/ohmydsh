// EDIT mode (design 06). Empty: a drop zone that sets the `source` input. With a source: the picture large in the stage, a floating tool palette
// (Brush, Eraser, Expand, Undo, Redo, Clear) in Inpaint / Expand, a "Mask covers N%" chip, the versions rail (Source, v1, v2…) and the action row.
// The prompt box owns the mode chips and the send button; this view feeds it: it exports the painted mask (`api.createMask`) into the `mask`
// input so Generate unlocks, and in Expand it grows the canvas with `api.expand` and sets the grown image + its mask as the inputs.
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Button, useKitStyles } from '../../kit/index.js'
import { api } from '../workbench/api.js'
import { cacheAssets } from '../workbench/gallery-data.js'
import { maskWarning } from '../workbench/mask-canvas.js'
import type { AssetRecord } from '../workbench/types.js'
import type { ModeViewProps } from '../page/mode-registry.js'
import { getState, updateDraft, useStudio } from '../page/studio-store.js'
import { editModeOf } from '../prompt/logic.js'
import { BRUSH, UI, clampNumber, type EditMode } from '../prompt/params.js'
import { downloadAsset, sendAssetTo } from '../stage/actions.js'
import { fitInside } from './zoom.js'
import { useBox } from '../stage/box.js'
import { useNow } from '../stage/data.js'
import { ts } from '../stage/i18n.js'
import { MetaLine } from '../stage/MetaLine.js'
import { RecentRail, useStageStyles } from '../stage/index.js'
import { toast } from '../stage/toast.js'
import { discardUnused, setMaskInput, setSourceInput, useModeSource, useStageVersions } from './data.js'
import { DropZone } from './DropZone.js'
import { ExpandFrame } from './ExpandFrame.js'
import { isPadded, NO_PAD, padProblem, type Pad } from './expand.js'
import { tm } from './i18n.js'
import { IconArrowRight, IconDownload, IconEnhance, IconEye, IconEyeOff, IconLayers, IconCircle, IconRetry, IconVideo } from './icons.js'
import { FailureBanner, ProgressRow } from './JobStatus.js'
import { MaskPainter, steppedBrush, workSize, type Tool } from './mask-painter.js'
import { ModeShell } from './ModeShell.js'
import { PaintFrame } from './PaintFrame.js'
import { Palette, usePaletteKeys } from './Palette.js'
import { VersionsRail, type RailEntry } from './VersionsRail.js'
import { versionLabel } from './versions.js'

/** Room kept under the picture for the meta line and the action row. */
const RESERVED = 112
/** …and when an older version is on show (a note and the meta line come first). */
const RESERVED_RESULT = 226
/** Width the palette takes beside the expand frame (so it never covers the left handle). */
const EXPAND_GUTTER = 60

/** Grown canvases made in this page: expanded image id → the picture it grew from. */
const expandOrigins = new Map<string, string>()
export const originOf = (id: string | undefined): string | undefined => (id === undefined ? undefined : expandOrigins.get(id) ?? id)
/** Test seam. */
export const forgetExpansions = (): void => { expandOrigins.clear() }

export const setEditMode = (mode: EditMode): void => {
  updateDraft('edit', { op: mode === 'edit' ? 'edit' : 'inpaint', params: { ...getState().drafts.edit.params, [UI.editMode]: mode } })
}
export const setBrushSize = (size: number): void => {
  updateDraft('edit', { params: { ...getState().drafts.edit.params, [UI.brush]: clampNumber(Math.round(size), BRUSH.min, BRUSH.max) } })
}

export function EditView({ scope }: ModeViewProps) {
  useKitStyles()
  const { id, asset } = useModeSource('edit')
  if (id === undefined) {
    return <ModeShell mode="edit" state="empty" stage={<div className="svs-stage svm-stage"><DropZone mode="edit" scope={scope} /></div>}
      rail={<RecentRail mode="edit" scope={scope} onPick={(picked) => { cacheAssets([picked]); setSourceInput('edit', picked) }} />} />
  }
  return <EditWorkspace scope={scope} sourceId={id} source={asset} />
}

type MaskState = 'idle' | 'saving' | 'ready' | 'empty' | 'full' | 'error'
type ExpandState = 'idle' | 'preparing' | 'ready' | 'error'

function EditWorkspace({ scope, sourceId, source }: { scope: ModeViewProps['scope']; sourceId: string; source: AssetRecord | undefined }) {
  useStageStyles()
  const originId = originOf(sourceId) ?? sourceId
  const stage = useStageVersions('edit', originId, 'source')
  const origin = stage.root?.id === originId ? stage.root : stage.versions.find((v) => v.id === originId) ?? (source !== undefined && source.id === originId ? source : undefined)
  const originAsset = origin ?? (sourceId === originId ? source : undefined)
  const { batch, shown } = stage
  const phase = batch.view.phase
  const busy = phase === 'active' || phase === 'loading'
  const failedPhase = phase === 'failed' || phase === 'canceled' || phase === 'attention'
  const now = useNow(busy, 1000)

  const draft = useStudio((s) => s.drafts.edit)
  const editMode = editModeOf(draft)
  const brush = typeof draft.params[UI.brush] === 'number' ? (draft.params[UI.brush] as number) : BRUSH.default
  const [brushTool, setBrushTool] = useState<'brush' | 'eraser'>('brush')
  const tool: Tool = editMode === 'expand' ? 'expand' : brushTool
  const [showMask, setShowMask] = useState(true)
  const [pad, setPad] = useState<Pad>(NO_PAD)
  const [maskState, setMaskState] = useState<MaskState>('idle')
  const [expandState, setExpandState] = useState<ExpandState>('idle')
  const [tick, bump] = useReducer((n: number) => n + 1, 0)
  const [outer, box] = useBox()

  const w = originAsset?.width; const h = originAsset?.height
  const painter = useMemo(() => {
    if (w === undefined || h === undefined) return undefined
    const size = workSize(w, h)
    return new MaskPainter(size.width, size.height)
  }, [originId, w, h]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPad(NO_PAD); setMaskState('idle'); setExpandState('idle'); setShowMask(true) }, [originId])

  /** The source on show is the one that can be edited. */
  const editable = shown !== undefined && shown.id === originId && originAsset !== undefined
  const palette = editMode !== 'edit' && editable
  const paintable = palette && !busy && editMode === 'inpaint'

  /* ---- mask → the `mask` input ---- */
  // Masks and grown canvases saved during this edit session and not used yet: superseded ones are discarded (see discardUnused).
  const pendingMasks = useRef<string[]>([])
  const pendingExpand = useRef<string[]>([])
  const settle = (pending: { current: string[] }, keep: readonly string[]): void => {
    const gone = pending.current.filter((id) => !keep.includes(id))
    pending.current = [...keep]
    void discardUnused(gone)
  }
  useEffect(() => () => { settle(pendingMasks, []); settle(pendingExpand, []) }, [originId]) // eslint-disable-line react-hooks/exhaustive-deps
  const maskSeq = useRef(0)
  useEffect(() => {
    const seq = ++maskSeq.current
    if (editMode !== 'inpaint' || painter === undefined || !editable) { setMaskInput('edit', undefined); setMaskState('idle'); return }
    if (painter.empty) { setMaskInput('edit', undefined); setMaskState('empty'); settle(pendingMasks, []); return }
    if (maskWarning(painter.fraction) === 'full') { setMaskInput('edit', undefined); setMaskState('full'); settle(pendingMasks, []); return }
    setMaskInput('edit', undefined) // the old mask no longer matches: Generate stays locked until the new one is saved
    setMaskState('saving')
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const { blob } = await painter.export()
          const saved = await api.createMask(blob, originId)
          if (seq !== maskSeq.current) return
          cacheAssets([saved.asset])
          const warning = maskWarning(saved.stats.editedFraction)
          if (warning !== undefined) { settle(pendingMasks, []); void discardUnused([saved.asset.id]); setMaskState(warning === 'empty' ? 'empty' : 'full'); return }
          settle(pendingMasks, [saved.asset.id])
          setMaskInput('edit', saved.asset.id); setMaskState('ready')
        } catch { if (seq === maskSeq.current) setMaskState('error') }
      })()
    }, 600)
    return () => { clearTimeout(timer) }
  }, [editMode, painter, tick, editable, originId])

  /* ---- Expand: grow the canvas, then the grown image + its mask are the inputs ---- */
  const expandSeq = useRef(0)
  const expandActive = editMode === 'expand' && editable
  useEffect(() => {
    const seq = ++expandSeq.current
    const current = getState().drafts.edit.inputs.find((i) => i.role === 'source')?.assetId
    const restore = (): void => { if (current !== undefined && current !== originId && originAsset !== undefined) setSourceInput('edit', originAsset, { keepStage: true }) }
    if (!expandActive || originAsset === undefined || w === undefined || h === undefined) { restore(); if (!expandActive) setExpandState('idle'); return }
    if (!isPadded(pad) || padProblem(pad, w, h) !== undefined) { restore(); setMaskInput('edit', undefined); setExpandState('idle'); settle(pendingExpand, []); return }
    setMaskInput('edit', undefined)
    setExpandState('preparing')
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const made = await api.expand({ assetId: originId, ...pad })
          if (seq !== expandSeq.current) return
          cacheAssets([made.image, made.mask])
          settle(pendingExpand, [made.image.id, made.mask.id])
          expandOrigins.set(made.image.id, originId)
          setSourceInput('edit', made.image, { keepStage: true })
          setMaskInput('edit', made.mask.id)
          setExpandState('ready')
        } catch { if (seq === expandSeq.current) setExpandState('error') }
      })()
    }, 700)
    return () => { clearTimeout(timer) }
  }, [expandActive, pad, originId, originAsset, w, h])

  /* ---- tools ---- */
  const selectTool = useCallback((next: Tool): void => {
    if (next === 'expand') { setEditMode('expand'); return }
    setBrushTool(next)
    if (editModeOf(getState().drafts.edit) !== 'inpaint') setEditMode('inpaint')
  }, [])
  const undo = useCallback((): void => { if (painter?.undo() === true) bump() }, [painter])
  const redo = useCallback((): void => { if (painter?.redo() === true) bump() }, [painter])
  const clear = useCallback((): void => { painter?.clear(); bump() }, [painter])
  usePaletteKeys(palette && !busy, {
    onTool: selectTool, onUndo: undo, onRedo: redo,
    onBrush: (direction) => { setBrushSize(steppedBrush(typeof getState().drafts.edit.params[UI.brush] === 'number' ? (getState().drafts.edit.params[UI.brush] as number) : BRUSH.default, direction, BRUSH.min, BRUSH.max)) },
  })

  const reset = (): void => {
    painter?.reset(); bump(); setPad(NO_PAD); stage.pick(undefined); setShowMask(true)
    toast(tm('resetDone'))
  }
  const continueFrom = (): void => {
    if (shown === undefined) return
    setSourceInput('edit', shown)
    toast(tm('continued'))
  }

  /* ---- layout ---- */
  const result = shown !== undefined && shown.id !== originId
  const ar = shown?.width !== undefined && shown.height !== undefined && shown.height > 0 ? shown.width / shown.height : 3 / 2
  const room = { width: Math.max(0, box.width), height: Math.max(0, box.height - (result ? RESERVED_RESULT : RESERVED) - (failedPhase ? 48 : 0)) }
  const frame = fitInside(room, ar)

  /* ---- rail ---- */
  const entries: RailEntry[] = useMemo(() => {
    const list: RailEntry[] = []
    if (stage.root !== undefined) list.push({ asset: stage.root, label: tm('source'), current: stage.root.id === originId })
    stage.versions.forEach((v, i) => { list.push({ asset: v, label: versionLabel(i), current: v.id === originId }) })
    return list
  }, [stage.root, stage.versions, originId])
  const shownEntry = entries.find((e) => e.asset.id === shown?.id)

  const pct = painter === undefined ? 0 : painter.fraction
  const maskChip = maskState === 'full' ? tm('maskFull') : painter === undefined || painter.empty ? tm('maskEmpty') : pct < 0.01 ? tm('maskCoversLess') : tm('maskCovers', { pct: Math.round(pct * 100) })
  const sizeText = originAsset?.width !== undefined && originAsset.height !== undefined ? { w: originAsset.width + pad.left + pad.right, h: originAsset.height + pad.top + pad.bottom } : undefined
  const expandNote = expandState === 'preparing' ? tm('expandPreparing') : expandState === 'error' ? tm('expandFailed') : originAsset?.width !== undefined && originAsset.height !== undefined && padProblem(pad, originAsset.width, originAsset.height) === 'too-big' ? tm('expandTooBig') : !isPadded(pad) ? tm('expandNone') : undefined

  const hud = (
    <div className="svm-hud" data-hud="">
      {editMode === 'inpaint' && editable && (
        <>
          <span className="svs-chipglass" data-chip="brush"><IconCircle size={13} />{tm('brushHud', { n: brush })}</span>
          <span className="svs-chipglass" data-chip="mask" data-state={maskState} aria-busy={maskState === 'saving' || undefined} role="status"><IconLayers size={13} />{maskState === 'error' ? tm('maskFailed') : maskChip}</span>
        </>
      )}
      {editMode === 'expand' && editable && sizeText !== undefined && (
        <>
          <span className="svs-chipglass" data-chip="canvas"><IconLayers size={13} />{tm('expandHud', { w: sizeText.w, h: sizeText.h })}</span>
          {expandNote !== undefined && <span className="svs-chipglass" data-chip="expand-note" role="status">{expandNote}</span>}
        </>
      )}
    </div>
  )

  const paletteNode = palette ? <Palette tool={tool} onTool={selectTool} canUndo={painter?.canUndo === true} canRedo={painter?.canRedo === true} onUndo={undo} onRedo={redo} onClear={clear} disabled={busy} /> : null

  let canvas: React.ReactNode
  if (shown === undefined || originAsset === undefined) {
    canvas = <div className="svm-frame svs-tile-skeleton" style={{ width: frame.width, height: frame.height }} aria-busy="true" />
  } else if (editMode === 'expand' && editable) {
    canvas = <ExpandFrame asset={originAsset} pad={pad} onPad={setPad} box={{ width: Math.max(80, room.width - EXPAND_GUTTER), height: room.height }} disabled={busy}>{hud}</ExpandFrame>
  } else {
    canvas = (
      <PaintFrame asset={shown} width={frame.width} height={frame.height} painter={editable ? painter : undefined} tick={tick} tool={tool} brush={brush} paintable={paintable} showMask={showMask} onChange={bump} busy={busy}>
        {busy && <><span className="svs-shimmer" aria-hidden="true" /><span className="svs-gen-pill">{tm('generating')}</span></>}
        {hud}
      </PaintFrame>
    )
  }

  const download = (): void => { if (shown !== undefined) downloadAsset(shown) }
  const stageNode = (
    <div className="svs-stage svm-stage" ref={outer} data-phase={phase} data-svm-stage="edit">
      <div className="svm-stage-in">
        <div className="svm-canvas" data-palette={palette ? 'true' : undefined} data-edit-mode={editMode}>
          {canvas}
          {paletteNode}
        </div>
        <div className="svs-under svm-under" style={{ width: Math.max(frame.width, 320) }}>
          {result && shownEntry !== undefined && <p className="svm-viewing" role="status">{tm('viewing', { label: shownEntry.label })}</p>}
          {result && shown !== undefined && <MetaLine assets={[shown]} job={batch.job} request={batch.request} scope={scope} now={now} />}
          {busy && <ProgressRow batch={batch} />}
          <FailureBanner mode="edit" batch={batch} />
          {!busy && (
            <div className="svs-actions svm-actions" role="group" aria-label={tm('actions')} data-actions="">
              <div className="svs-act-l">
                {palette && editMode === 'inpaint' && <button type="button" className="svs-btn" data-action="mask-toggle" aria-pressed={!showMask} onClick={() => { setShowMask((v) => !v) }}>{showMask ? <IconEyeOff size={15} /> : <IconEye size={15} />}<span>{showMask ? tm('hideMask') : tm('showMask')}</span></button>}
                <button type="button" className="svs-btn" data-action="reset" onClick={reset}><IconRetry size={15} /><span>{tm('reset')}</span></button>
                <button type="button" className="svs-btn" data-action="download" disabled={shown === undefined} onClick={download}><IconDownload size={15} /><span>{tm('download')}</span></button>
                {result && <Button size="sm" variant="primary" data-action="continue" icon={<IconArrowRight size={14} />} onClick={continueFrom}>{tm('continueFrom')}</Button>}
              </div>
              {shown !== undefined && (
                <div className="svs-sendto" role="group" aria-label={tm('sendTo')}>
                  <span className="svs-sendto-l">{tm('sendTo')}</span>
                  <button type="button" className="svs-btn is-outline" data-send="enhance" onClick={() => { sendAssetTo('enhance', shown) }}><IconEnhance size={15} /><span>{tm('toEnhance')}</span></button>
                  <button type="button" className="svs-btn is-outline" data-send="video" onClick={() => { sendAssetTo('video', shown) }}><IconVideo size={15} /><span>{tm('toVideo')}</span></button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return (
    <ModeShell mode="edit" state="source" stage={stageNode}
      rail={<VersionsRail entries={entries} selectedId={shown?.id} galleryKind="image" onPick={(entry) => { stage.pick(entry.asset.id) }} />} />
  )
}

// The empty state of Edit / Enhance / Restyle: a drop zone that sets the mode's source. Drop a file, paste with Ctrl+V, Upload, pick from the
// Gallery (the prompt box's slot picker) or click one of the recent pictures.
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { Button } from '../../kit/index.js'
import { api, posterUrl, thumbUrl } from '../workbench/api.js'
import { cacheAssets } from '../workbench/gallery-data.js'
import type { AssetRecord } from '../workbench/types.js'
import { useStudio, type Scope } from '../page/studio-store.js'
import { DRAG_MIME, hasDroppable } from '../prompt/AttachmentTiles.js'
import { useRecentAssets } from '../prompt/hooks.js'
import type { SlotSpec } from '../prompt/logic.js'
import { SlotPicker } from '../prompt/SlotPicker.js'
import { errorText } from '../workbench/ui.js'
import { accepts, importSource, roleOf, setSourceInput, SOURCE_ACCEPTS, type SourceMode } from './data.js'
import { tm } from './i18n.js'
import { IconDropImage, IconGallery, IconUpload, IconVideo } from './icons.js'
import { isTyping } from './mask-painter.js'

const TITLE = { edit: 'dropEditTitle', enhance: 'dropEnhanceTitle', restyle: 'dropRestyleTitle' } as const
const WHAT = { image: 'whatImage', video: 'whatVideo', media: 'whatMedia' } as const

export interface DropZoneProps { mode: SourceMode; scope: Scope }

export function DropZone({ mode, scope }: DropZoneProps) {
  const accept = SOURCE_ACCEPTS[mode]
  const draft = useStudio((s) => s.drafts[mode])
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [picker, setPicker] = useState<HTMLElement | undefined>()
  const galleryRef = useRef<HTMLButtonElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const recent = useRecentAssets(accept, scope.source !== 'none' ? scope.sessionId : undefined, true)

  const upload = useCallback(async (files: readonly File[]): Promise<void> => {
    setError(undefined); setBusy(true)
    try {
      if ((await importSource(mode, files)) === undefined) setError(tm('wrongKind', { what: tm(WHAT[accept]) }))
    } catch (e) { setError(`${tm('uploadFailed')}: ${errorText(e)}`) } finally { setBusy(false) }
  }, [mode, accept])

  const take = useCallback((asset: AssetRecord): void => {
    if (!accepts(mode, asset)) { setError(tm('wrongKind', { what: tm(WHAT[accept]) })); return }
    cacheAssets([asset]); setSourceInput(mode, asset); setError(undefined)
  }, [mode, accept])

  // Ctrl+V anywhere on the page (not in a text field) with an image or video on the clipboard.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent): void => {
      if (isTyping(event.target)) return
      const files = [...(event.clipboardData?.files ?? [])]
      if (files.length === 0) return
      event.preventDefault()
      void upload(files)
    }
    window.addEventListener('paste', onPaste)
    return () => { window.removeEventListener('paste', onPaste) }
  }, [upload])

  const onDragOver = (event: DragEvent): void => { if (hasDroppable(event.dataTransfer.types)) { event.preventDefault(); setOver(true) } }
  const onDrop = (event: DragEvent): void => {
    setOver(false)
    const id = event.dataTransfer.getData(DRAG_MIME)
    if (id !== '') {
      event.preventDefault()
      api.asset(id).then((r) => { take(r.asset) }, (e: unknown) => { setError(errorText(e)) })
    } else if (event.dataTransfer.files.length > 0) { event.preventDefault(); void upload([...event.dataTransfer.files]) }
  }

  const pasteFromClipboard = async (): Promise<void> => {
    try {
      const items = await navigator.clipboard.read()
      const files: File[] = []
      for (const item of items) for (const type of item.types) if (type.startsWith('image/') || type.startsWith('video/')) files.push(new File([await item.getType(type)], `pasted.${type.split('/')[1] ?? 'png'}`, { type }))
      setPicker(undefined)
      if (files.length === 0) setError(tm('wrongKind', { what: tm(WHAT[accept]) })); else await upload(files)
    } catch { setError(tm('uploadFailed')) }
  }

  const slot: SlotSpec = { id: 'source', role: roleOf(mode, accept === 'video' ? 'video' : 'image'), roles: [roleOf(mode, accept === 'video' ? 'video' : 'image')], label: 'slotSource', accepts: accept, multiple: false, max: 1, required: true, showEmpty: true }
  const picks = recent.items.filter((a) => accepts(mode, a) && !a.tags.includes('mask') && !a.tags.includes('outpaint')).slice(0, 8)
  const Icon = accept === 'video' ? IconVideo : IconDropImage

  return (
    <div className="svm-empty" data-svm-empty={mode}>
      <div className="svm-drop" data-over={over ? 'true' : undefined} data-busy={busy ? 'true' : undefined} onDragOver={onDragOver} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false) }} onDrop={onDrop}>
        <span className="svm-drop-ic"><Icon size={24} /></span>
        <b>{over ? tm('dropOver') : busy ? tm('uploading') : tm(TITLE[mode])}</b>
        <span className="svm-drop-hint">{tm('dropHint', { what: tm(WHAT[accept]) })}</span>
        <span className="svm-drop-sub">{accept === 'video' ? tm('dropSubVideo') : tm('dropSub')}</span>
        <div className="svm-drop-b">
          <Button size="sm" variant="primary" icon={<IconUpload size={14} />} disabled={busy} onClick={() => { fileRef.current?.click() }}>{tm('upload')}</Button>
          <Button ref={galleryRef} size="sm" variant="outline" icon={<IconGallery size={14} />} aria-haspopup="dialog" onClick={() => { setPicker(galleryRef.current ?? undefined) }}>{tm('gallery')}</Button>
        </div>
        {error !== undefined && <p className="svm-drop-err" role="alert">{error}</p>}
      </div>
      {picks.length > 0 && (
        <div className="svm-picks" role="group" aria-label={tm('recentPicks')}>
          <span className="svm-picks-h">{tm('recentPicks')}</span>
          {picks.map((a) => (
            <button key={a.id} type="button" className="svm-pick" data-asset-id={a.id} aria-label={tm('pickAria', { title: a.title ?? a.prompt ?? a.id })} title={a.title ?? a.prompt ?? a.id} onClick={() => { take(a) }}>
              <img src={a.kind === 'video' ? posterUrl(a.id) : thumbUrl(a.id, 128)} alt="" draggable={false} loading="lazy" />
            </button>
          ))}
        </div>
      )}
      <input ref={fileRef} type="file" hidden tabIndex={-1} aria-hidden="true" accept={accept === 'image' ? 'image/*' : accept === 'video' ? 'video/*' : 'image/*,video/*'}
        onChange={(e) => { const files = e.target.files === null ? [] : [...e.target.files]; e.target.value = ''; if (files.length > 0) void upload(files) }} />
      {picker !== undefined && (
        <SlotPicker slot={slot} anchor={picker} draft={draft} sessionId={scope.source !== 'none' ? scope.sessionId : undefined}
          onClose={() => { setPicker(undefined) }} onUpload={() => { setPicker(undefined); fileRef.current?.click() }} onPaste={() => { void pasteFromClipboard() }}
          onPick={(asset) => { take(asset); setPicker(undefined) }} />
      )}
    </div>
  )
}

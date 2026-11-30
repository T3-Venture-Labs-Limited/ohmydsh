// Full-size preview of a stage result (adapted from the workbench lightbox, which stays until the polish phase): arrows/←→ move through the
// batch, side panel with prompt, settings and lineage, and the same "send to" actions as the row (one Edit button; the old one had two Inpaint buttons).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconButton, SegmentedControl } from '../../kit/index.js'
import { useModalLayer } from '../../kit/modal-layer.js'
import { useKitStyles } from '../../kit/styles.js'
import { api, fileUrl, posterUrl, thumbUrl } from '../workbench/api.js'
import { cacheAssets } from '../workbench/gallery-data.js'
import { bytes, duration as durationText, usd, when } from '../workbench/format.js'
import { labelOf } from '../workbench/live.js'
import type { AssetEdge, AssetRecord, ChatRef } from '../workbench/types.js'
import { studioBus } from '../studio-bus.js'
import type { MakeMode } from '../page/studio-store.js'
import { IconClose } from '../page/icons.js'
import { copyText, downloadAsset, sendAssetTo, sendLabel, sendTargets, toggleFav, type SendTarget } from './actions.js'
import { useAssetRecords } from './data.js'
import { useDeleteFlow } from './delete-flow.js'
import { ts } from './i18n.js'
import { IconChevronLeft, IconChevronRight, IconCopy, IconDownload, IconHeart, IconImagePlus, IconTrash } from './icons.js'
import { toast } from './toast.js'

interface Detail { chat?: ChatRef | undefined; parents: AssetEdge[]; children: AssetEdge[]; nodes: AssetRecord[]; edges: AssetEdge[] }

export interface LightboxProps { mode: MakeMode; assetIds: readonly string[]; startId: string; onClose: () => void }

export function Lightbox({ mode, assetIds, startId, onClose }: LightboxProps) {
  useKitStyles()
  const dialog = useRef<HTMLDivElement>(null)
  const [currentId, setCurrentId] = useState(startId)
  const [pane, setPane] = useState<'details' | 'lineage'>('details')
  const [detail, setDetail] = useState<Detail | undefined>()
  useModalLayer(dialog, true, onClose)
  const { assets } = useAssetRecords([currentId])
  const asset = assets[0]
  const { ask, dialog: confirm } = useDeleteFlow(mode, (ids) => {
    if (!ids.includes(currentId)) return
    const rest = assetIds.filter((id) => id !== currentId)
    const next = rest[Math.max(0, assetIds.indexOf(currentId) - 1)] ?? rest[0]
    if (next === undefined) onClose(); else setCurrentId(next)
  })

  useEffect(() => {
    let live = true
    setDetail(undefined)
    void Promise.all([api.asset(currentId), api.lineage(currentId)]).then(([one, graph]) => {
      if (!live) return
      cacheAssets([one.asset, ...graph.nodes])
      setDetail({ chat: one.chat, parents: one.parents, children: one.children, nodes: graph.nodes, edges: graph.edges })
    }, () => undefined)
    return () => { live = false }
  }, [currentId])

  const index = assetIds.indexOf(currentId)
  const go = useCallback((step: number) => { const next = assetIds[index + step]; if (next !== undefined) setCurrentId(next) }, [assetIds, index])
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey) }
  }, [go])

  const params = useMemo(() => (asset?.params === undefined ? [] : Object.entries(asset.params)), [asset])
  const video = asset?.kind === 'video'
  const label = asset === undefined ? ts('lightbox') : asset.title ?? asset.prompt ?? asset.id
  const send = (target: SendTarget): void => { if (asset !== undefined) { onClose(); sendAssetTo(target, asset) } }
  const targets: SendTarget[] = asset === undefined ? [] : [...sendTargets(asset.kind), ...(asset.kind === 'image' ? ['reference' as const] : [])]

  return createPortal(
    <div className="dk-modal-root svs-lb-root" role="presentation">
      <div className="dk-modal-mask" aria-hidden="true" onClick={onClose} />
      <div ref={dialog} tabIndex={-1} className="dk-modal svs-lb" role="dialog" aria-modal="true" aria-label={label}>
        <div className="svs-lb-stage">
          {asset === undefined ? <div className="svs-lb-loading" role="status">{ts('loadingResult')}</div>
            : video ? <video key={asset.id} src={fileUrl(asset.id)} poster={posterUrl(asset.id)} controls autoPlay loop playsInline />
              : <img key={asset.id} src={fileUrl(asset.id)} alt={label} />}
          {index > 0 && <button type="button" className="svs-lb-nav is-prev" aria-label={ts('previous')} onClick={() => { go(-1) }}><IconChevronLeft size={20} /></button>}
          {index >= 0 && index < assetIds.length - 1 && <button type="button" className="svs-lb-nav is-next" aria-label={ts('next')} onClick={() => { go(1) }}><IconChevronRight size={20} /></button>}
        </div>
        <aside className="svs-lb-side">
          <div className="svs-lb-head">
            <SegmentedControl<'details' | 'lineage'> id="svs-lb-pane" label={ts('lightbox')} value={pane} onChange={setPane} options={[{ value: 'details', label: ts('details') }, { value: 'lineage', label: ts('lineage') }]} />
            <span className="svs-grow" />
            {asset !== undefined && <IconButton label={asset.favorite ? ts('unfavourite') : ts('favourite')} aria-pressed={asset.favorite} icon={<IconHeart size={15} filled={asset.favorite} />} onClick={() => { void toggleFav(asset) }} />}
            <IconButton label={ts('close')} icon={<IconClose size={14} />} onClick={onClose} />
          </div>
          {asset !== undefined && pane === 'details' && (
            <>
              {asset.prompt !== undefined && (
                <div className="svs-lb-block">
                  <div className="svs-lb-row"><h3>{ts('prompt')}</h3><IconButton label={ts('copyPrompt')} icon={<IconCopy size={14} />} onClick={() => { void copyText(asset.prompt ?? '').then((ok) => { toast(ok ? ts('promptCopied') : ts('copyFailed'), ok ? 'ok' : 'error') }) }} /></div>
                  <p className="svs-lb-prompt">{asset.prompt}</p>
                  {asset.negativePrompt !== undefined && asset.negativePrompt !== '' && <><h3>{ts('negativePrompt')}</h3><p className="svs-lb-prompt">{asset.negativePrompt}</p></>}
                </div>
              )}
              <dl className="svs-kv">
                <dt>{ts('model')}</dt><dd>{asset.modelId !== undefined ? labelOf(asset.modelId) : asset.origin?.model ?? ts('unknownModel')}</dd>
                <dt>{ts('size')}</dt><dd>{asset.width !== undefined ? `${String(asset.width)}×${String(asset.height ?? '')} · ` : ''}{video && asset.durationMs !== undefined ? `${durationText(asset.durationMs)} · ` : ''}{bytes(asset.bytes)}</dd>
                {asset.sessionId !== undefined && (
                  <><dt>{ts('fromChat')}</dt><dd>
                    <span>{detail === undefined ? '…' : detail.chat?.title ?? ts('untitledChat')}</span>
                    {studioBus.canOpenChat() && <> <button type="button" className="svs-link" onClick={() => { onClose(); studioBus.openChat(asset.sessionId!) }}>{ts('openChat')}</button></>}
                  </dd></>
                )}
                <dt>{ts('created')}</dt><dd>{when(asset.createdAt)}</dd>
                {asset.costUsd !== undefined && <><dt>{ts('cost')}</dt><dd>{usd(asset.costUsd)}</dd></>}
                {asset.seed !== undefined && <><dt>{ts('seed')}</dt><dd>{asset.seed}</dd></>}
                {params.length > 0 && <><dt>{ts('params')}</dt><dd>{params.map(([k, v]) => `${k}: ${String(v)}`).join(' · ')}</dd></>}
              </dl>
            </>
          )}
          {pane === 'lineage' && <Lineage detail={detail} current={currentId} onOpen={setCurrentId} />}
          {asset !== undefined && (
            <div className="svs-lb-block">
              <h3>{ts('actionsHead')}</h3>
              <div className="svs-lb-actions">
                {targets.map((t) => <button key={t} type="button" className="svs-btn is-outline" data-send={t} onClick={() => { send(t) }}>{t === 'reference' ? <IconImagePlus size={15} /> : null}<span>{sendLabel(t)}</span></button>)}
                <button type="button" className="svs-btn" onClick={() => { downloadAsset(asset) }}><IconDownload size={15} /><span>{ts('download')}</span></button>
                <button type="button" className="svs-btn is-danger" onClick={() => { ask([asset]) }}><IconTrash size={15} /><span>{ts('delete')}</span></button>
              </div>
            </div>
          )}
        </aside>
        {confirm}
      </div>
    </div>,
    document.body,
  )
}

function Lineage({ detail, current, onOpen }: { detail: Detail | undefined; current: string; onOpen: (id: string) => void }) {
  const nodes = useMemo(() => new Map((detail?.nodes ?? []).map((n) => [n.id, n])), [detail])
  if (detail === undefined) return <div className="svs-lb-loading" role="status">{ts('loadingResult')}</div>
  if (detail.edges.length === 0) return <p className="svs-muted">{ts('lineageEmpty')}</p>
  // Depth relative to the current asset: ancestors negative, descendants positive.
  const depth = new Map<string, number>([[current, 0]])
  const up = (id: string, d: number): void => { for (const e of detail.edges.filter((x) => x.childId === id)) if (!depth.has(e.parentId)) { depth.set(e.parentId, d - 1); up(e.parentId, d - 1) } }
  const down = (id: string, d: number): void => { for (const e of detail.edges.filter((x) => x.parentId === id)) if (!depth.has(e.childId)) { depth.set(e.childId, d + 1); down(e.childId, d + 1) } }
  up(current, 0); down(current, 0)
  const levels = new Map<number, string[]>()
  for (const [id, d] of depth) levels.set(d, [...(levels.get(d) ?? []), id])
  const ordered = [...levels.entries()].sort((a, b) => a[0] - b[0])
  const roleOf = (child: string): string => detail.edges.find((e) => e.childId === child)?.role ?? ''
  return (
    <div className="svs-lb-block">
      {ordered.map(([level, ids]) => (
        <div key={level} className="svs-lb-block">
          <h3>{level < 0 ? ts('parents') : level > 0 ? ts('children') : ts('thisAsset')}</h3>
          <div className="svs-lineage">
            {ids.map((id) => {
              const n = nodes.get(id)
              return (
                <button key={id} type="button" className="svs-lineage-item" aria-current={id === current} onClick={() => { onOpen(id) }} title={n?.prompt ?? id}>
                  <span>{n !== undefined ? <img src={thumbUrl(id, 128)} alt="" loading="lazy" /> : null}</span>
                  <span>{level > 0 ? roleOf(id).replace(/_/g, ' ') : n?.kind ?? ''}</span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

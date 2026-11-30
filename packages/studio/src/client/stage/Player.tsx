// Video on the stage: one large player with custom controls (play/pause, time, scrub, mute, fullscreen, ⋯), poster from the asset's
// poster image; and the generating card (ETA headline, rotating status, bar, Cancel).
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Menu, type MenuEntry } from '../../kit/index.js'
import { fileUrl, posterUrl } from '../workbench/api.js'
import { labelOf } from '../workbench/live.js'
import type { AssetRecord, JobView } from '../workbench/types.js'
import { IconSpinner, IconVideo } from '../page/icons.js'
import { downloadAsset, copyText } from './actions.js'
import { clock, etaLabel, etaSeconds } from './batch.js'
import { ts } from './i18n.js'
import { IconCopy, IconDownload, IconMaximize, IconMore, IconOpen, IconPause, IconPlay, IconTrash, IconVolume, IconVolumeOff } from './icons.js'
import { toast } from './toast.js'

export interface PlayerProps {
  asset: AssetRecord
  width: number
  height: number
  /** Resolution label for the top chip ("720p"). */
  resolution?: string | undefined
  onOpen: (asset: AssetRecord) => void
  onDelete: (asset: AssetRecord) => void
}

export function VideoPlayer({ asset, width, height, resolution, onOpen, onDelete }: PlayerProps) {
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState((asset.durationMs ?? 0) / 1000)
  const [fullscreen, setFullscreen] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => { setPlaying(false); setTime(0); setDuration((asset.durationMs ?? 0) / 1000); setFailed(false) }, [asset.id, asset.durationMs])
  useEffect(() => {
    const onChange = (): void => { setFullscreen(document.fullscreenElement === box.current) }
    document.addEventListener('fullscreenchange', onChange)
    return () => { document.removeEventListener('fullscreenchange', onChange) }
  }, [])

  const toggle = (): void => {
    const el = video.current
    if (el === null) return
    if (el.paused) { void Promise.resolve(el.play()).catch(() => { setFailed(true) }) } else el.pause()
  }
  const toggleMute = (): void => { const el = video.current; if (el === null) return; el.muted = !el.muted; setMuted(el.muted) }
  const toggleFullscreen = (): void => {
    const el = box.current
    if (el === null) return
    if (document.fullscreenElement === el) void document.exitFullscreen()
    else void el.requestFullscreen?.()
  }
  const seek = (value: number): void => { const el = video.current; if (el === null) return; el.currentTime = value; setTime(value) }
  const onKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement) return
    if (event.key === ' ' || event.key === 'k') { event.preventDefault(); toggle() }
    else if (event.key === 'm') toggleMute()
    else if (event.key === 'f') toggleFullscreen()
  }

  const items: MenuEntry[] = [
    { id: 'open', label: ts('openFullscreen'), icon: <IconOpen size={15} /> },
    { id: 'download', label: ts('download'), icon: <IconDownload size={15} /> },
    ...(asset.prompt === undefined ? [] : [{ id: 'copy', label: ts('copyPrompt'), icon: <IconCopy size={15} /> }]),
    { type: 'separator', id: 'sep' },
    { id: 'delete', label: ts('delete'), icon: <IconTrash size={15} />, danger: true },
  ]
  const run = (id: string): void => {
    if (id === 'open') onOpen(asset)
    else if (id === 'download') downloadAsset(asset)
    else if (id === 'copy' && asset.prompt !== undefined) void copyText(asset.prompt).then((ok) => { toast(ok ? ts('promptCopied') : ts('copyFailed'), ok ? 'ok' : 'error') })
    else if (id === 'delete') onDelete(asset)
  }
  const pct = duration > 0 ? Math.min(100, (time / duration) * 100) : 0
  const chip = [labelOf(asset.modelId ?? ''), resolution, duration > 0 ? ts('videoSeconds', { n: Math.round(duration) }) : undefined].filter((x) => x !== undefined && x !== '').join(' · ')

  return (
    <div ref={box} className="svs-player" style={{ width, height }} data-playing={playing ? 'true' : 'false'} tabIndex={0} role="group" aria-label={asset.title ?? asset.prompt ?? ts('stage')} onKeyDown={onKey}>
      <video
        ref={video} src={fileUrl(asset.id)} poster={posterUrl(asset.id)} preload="metadata" playsInline loop={false}
        onClick={toggle}
        onPlay={() => { setPlaying(true) }} onPause={() => { setPlaying(false) }} onEnded={() => { setPlaying(false) }}
        onTimeUpdate={(e) => { setTime(e.currentTarget.currentTime) }}
        onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration) }}
        onVolumeChange={(e) => { setMuted(e.currentTarget.muted) }}
        onError={() => { setFailed(true) }}
      />
      <div className="svs-pl-top">
        <span className="svs-chipglass"><IconVideo size={14} />{chip}</span>
        {asset.hasAudio === true && <span className="svs-chipglass"><IconVolume size={14} />{ts('audio')}</span>}
      </div>
      {failed && <div className="svs-pl-failed" role="alert">{ts('missing')}</div>}
      {!playing && !failed && <button type="button" className="svs-pl-center" aria-label={ts('play')} onClick={toggle}><IconPlay size={26} /></button>}
      <div className="svs-pl-bar">
        <button type="button" className="svs-pl-btn" aria-label={playing ? ts('pause') : ts('play')} onClick={toggle}>{playing ? <IconPause size={16} /> : <IconPlay size={16} />}</button>
        <span className="svs-pl-time">{clock(time)} / {clock(duration)}</span>
        <input
          type="range" className="svs-scrub" min={0} max={duration > 0 ? duration : 1} step={0.01} value={Math.min(time, duration > 0 ? duration : 1)}
          aria-label={ts('seek')} aria-valuetext={`${clock(time)} / ${clock(duration)}`} style={{ '--p': `${String(pct)}%` } as React.CSSProperties}
          onChange={(e) => { seek(Number(e.target.value)) }}
        />
        <button type="button" className="svs-pl-btn" aria-label={muted ? ts('unmute') : ts('mute')} aria-pressed={muted} onClick={toggleMute}>{muted ? <IconVolumeOff size={16} /> : <IconVolume size={16} />}</button>
        <button type="button" className="svs-pl-btn" aria-label={fullscreen ? ts('exitFullscreen') : ts('fullscreen')} onClick={toggleFullscreen}><IconMaximize size={16} /></button>
        <Menu label={ts('more')} items={items} onSelect={run} side="top" align="end">
          <button type="button" className="svs-pl-btn" aria-label={ts('more')}><IconMore size={16} /></button>
        </Menu>
      </div>
    </div>
  )
}

const STATUS_KEYS = ['videoStatus1', 'videoStatus2', 'videoStatus3', 'videoStatus4'] as const

/** The player-sized card shown while a video generates. */
export function VideoGenerating({ job, width, height, now, onCancel, canceling }: { job: JobView; width: number; height: number; now: number; onCancel: () => void; canceling: boolean }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => { setStep((s) => s + 1) }, 5000)
    return () => { clearInterval(timer) }
  }, [])
  const queued = job.state === 'queued'
  const eta = etaSeconds(job, now)
  const head = queued ? ts('queued') : job.state === 'submitting' ? ts('starting') : etaLabel(eta, true)
  const status = job.message !== undefined && job.message !== '' ? job.message : ts(STATUS_KEYS[step % STATUS_KEYS.length]!)
  const pct = job.progress === undefined ? undefined : Math.round(job.progress * 100)
  return (
    <div className="svs-player svs-player-gen" style={{ width, height }} aria-busy="true" data-generating="true">
      <span className="svs-shimmer" aria-hidden="true" />
      <div className="svs-eta" role="status">
        <h2>{head}</h2>
        <p><IconSpinner size={15} className="svs-spin" />{status}</p>
        <span className={`svs-gen-bar svs-eta-bar${pct === undefined ? ' is-indeterminate' : ''}`} role="progressbar" aria-label={ts('generating')} aria-valuemin={0} aria-valuemax={100} {...(pct === undefined ? {} : { 'aria-valuenow': pct })}>
          <i style={pct === undefined ? undefined : { width: `${String(pct)}%` }} />
        </span>
        <button type="button" className="svs-btn" disabled={canceling} onClick={onCancel}>{canceling ? ts('canceling') : ts('cancel')}</button>
      </div>
    </div>
  )
}

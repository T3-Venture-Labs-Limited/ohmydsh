// Synchronised playback of two videos (Enhance and Restyle compare a source with its result). A plain class so the logic is testable with fake
// elements: the master drives `time`, followers that drift more than DRIFT_SECONDS are pulled back, play / pause / seek / volume reach everyone,
// and an element that appears later (the view mode switched) joins at the current time and play state.

export interface VideoLike {
  currentTime: number
  paused: boolean
  muted: boolean
  duration: number
  play(): Promise<void> | void
  pause(): void
}

export const DRIFT_SECONDS = 0.15
/** Roles are fixed names; `after` (the result) is the master and the only one that is ever audible. */
export type SyncRole = 'before' | 'after'

export interface SyncSnapshot { playing: boolean; time: number; duration: number; muted: boolean }

export const needsResync = (masterTime: number, followerTime: number, threshold: number = DRIFT_SECONDS): boolean => Math.abs(masterTime - followerTime) > threshold

export class SyncGroup {
  private readonly els = new Map<SyncRole, VideoLike>()
  private state: SyncSnapshot = { playing: false, time: 0, duration: 0, muted: false }
  private readonly listeners = new Set<() => void>()

  snapshot = (): SyncSnapshot => this.state
  subscribe = (listener: () => void): (() => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  private set(patch: Partial<SyncSnapshot>): void {
    const next = { ...this.state, ...patch }
    if (next.playing === this.state.playing && next.time === this.state.time && next.duration === this.state.duration && next.muted === this.state.muted) return
    this.state = next
    for (const listener of this.listeners) listener()
  }

  /** The element whose clock rules: the result when it is on screen, else the source. */
  private master(): VideoLike | undefined { return this.els.get('after') ?? this.els.get('before') }

  attach(role: SyncRole, el: VideoLike | null): void {
    if (el === null) { this.els.delete(role); return }
    this.els.set(role, el)
    el.muted = role === 'before' ? true : this.state.muted
    try { el.currentTime = this.state.time } catch { /* metadata not loaded yet: loadedmetadata seeks again */ }
    if (this.state.playing) this.start(el)
  }

  /** A duration known before the metadata loads (the asset record's), so the scrubber has its range at once. */
  hint(seconds: number): void { if (Number.isFinite(seconds) && seconds > 0) this.set({ duration: Math.max(this.state.duration, seconds) }) }

  /** Metadata arrived for one element: take the longest duration so the scrubber covers both, and honour a pending seek. */
  loaded(role: SyncRole, el: VideoLike): void {
    if (Number.isFinite(el.duration) && el.duration > 0) this.set({ duration: Math.max(this.state.duration, el.duration) })
    if (Math.abs(el.currentTime - this.state.time) > DRIFT_SECONDS) { try { el.currentTime = this.state.time } catch { /* ignore */ } }
    void role
  }

  /** `timeupdate` of an element: the master moves the clock, a drifting follower is pulled back. */
  tick(role: SyncRole, time: number): void {
    const master = this.master()
    const mine = this.els.get(role)
    if (mine === undefined) return
    if (mine === master) {
      this.set({ time })
      for (const [other, el] of this.els) if (other !== role && needsResync(time, el.currentTime)) el.currentTime = time
    } else if (master !== undefined && needsResync(master.currentTime, time)) {
      mine.currentTime = master.currentTime
    }
  }

  play(): void {
    if (this.els.size === 0) return
    this.set({ playing: true })
    for (const el of this.els.values()) this.start(el)
  }
  /** Start one element; when the browser refuses sound without a gesture, fall back to muted playback once, then give up for everyone. */
  private start(el: VideoLike): void {
    void Promise.resolve(el.play()).catch(() => {
      if (!el.muted) { el.muted = true; this.set({ muted: true }); this.start(el); return }
      for (const other of this.els.values()) other.pause()
      this.set({ playing: false })
    })
  }
  pause(): void {
    this.set({ playing: false })
    for (const el of this.els.values()) el.pause()
  }
  toggle(): void { if (this.state.playing) this.pause(); else this.play() }
  seek(time: number): void {
    const t = Math.max(0, this.state.duration > 0 ? Math.min(time, this.state.duration) : time)
    for (const el of this.els.values()) el.currentTime = t
    this.set({ time: t })
  }
  setMuted(muted: boolean): void {
    for (const [role, el] of this.els) el.muted = role === 'before' ? true : muted
    this.set({ muted })
  }
  /** Playback reached the end: rewind state, stop everyone. */
  ended(): void { this.set({ playing: false }) }
  /** A different pair of videos was loaded into the same elements: start over (the elements stay registered). */
  reset(): void {
    this.state = { playing: false, time: 0, duration: 0, muted: this.state.muted }
    for (const el of this.els.values()) { try { el.pause(); el.currentTime = 0 } catch { /* not loaded yet */ } }
    for (const listener of this.listeners) listener()
  }
}

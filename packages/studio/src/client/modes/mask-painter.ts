// The mask the Edit view paints: an alpha canvas (the painted area is opaque) plus the list of operations, so undo / redo replay them.
// All painting maths is the workbench's `mask-canvas.ts` (applyOp, replay, fractionOf, exportMaskPng); this class only owns the state.
//
// The working canvas is the source scaled down to WORK_MAX on its long side: the host normalises any mask to the source's exact size
// (`POST /masks`), so painting at a smaller size is fine and keeps strokes fast on very large images. Brush sizes are in working pixels.
import { applyOp, exportMaskPng, fractionOf, replay, type MaskOp } from '../workbench/mask-canvas.js'

export const WORK_MAX = 1536

export function workSize(width: number, height: number, max: number = WORK_MAX): { width: number; height: number; scale: number } {
  const w = Math.max(1, Math.round(width)); const h = Math.max(1, Math.round(height))
  const scale = Math.min(1, max / Math.max(w, h))
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scale }
}

export class MaskPainter {
  readonly canvas: HTMLCanvasElement
  private ops: MaskOp[] = []
  private redone: MaskOp[] = []
  private cover = 0
  /** Bumped on every change: effects key on it. */
  version = 0

  constructor(readonly width: number, readonly height: number) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = width; this.canvas.height = height
  }

  get canUndo(): boolean { return this.ops.length > 0 }
  get canRedo(): boolean { return this.redone.length > 0 }
  /** Painted share of the picture, 0-1. */
  get fraction(): number { return this.cover }
  get empty(): boolean { return this.cover <= 0 }

  private ctx(): CanvasRenderingContext2D | null { return this.canvas.getContext('2d') }
  private changed(): void { this.cover = fractionOf(this.canvas); this.version++ }

  commit(op: MaskOp): void {
    const ctx = this.ctx()
    if (ctx === null) return
    this.ops.push(op); this.redone = []
    applyOp(ctx, op)
    this.changed()
  }
  undo(): boolean {
    const last = this.ops.pop(); const ctx = this.ctx()
    if (last === undefined || ctx === null) return false
    this.redone.push(last); replay(ctx, this.ops); this.changed()
    return true
  }
  redo(): boolean {
    const next = this.redone.pop(); const ctx = this.ctx()
    if (next === undefined || ctx === null) return false
    this.ops.push(next); applyOp(ctx, next); this.changed()
    return true
  }
  clear(): void {
    if (this.ops.length === 0 && this.cover === 0) return
    this.commit({ type: 'clear' })
  }
  /** Forget everything (a different picture). */
  reset(): void {
    this.ops = []; this.redone = []
    this.ctx()?.clearRect(0, 0, this.width, this.height)
    this.cover = 0; this.version++
  }
  /** The mask as the PNG the host wants (white = change). */
  export(): Promise<{ blob: Blob; editedFraction: number }> { return exportMaskPng(this.canvas, 0) }
  /** Paint the mask (and an in-progress stroke) onto a visible canvas. */
  draw(target: HTMLCanvasElement, draft?: MaskOp): void {
    const ctx = target.getContext('2d')
    if (ctx === null) return
    ctx.clearRect(0, 0, target.width, target.height)
    ctx.drawImage(this.canvas, 0, 0)
    if (draft !== undefined) applyOp(ctx, draft)
  }
}

/** Palette shortcuts → tool. Only plain keys: nothing with a modifier. */
export type Tool = 'brush' | 'eraser' | 'expand'
export function toolForKey(key: string): Tool | undefined {
  switch (key.toLowerCase()) {
    case 'b': return 'brush'
    case 'e': return 'eraser'
    case 'x': return 'expand'
    default: return undefined
  }
}

/** Next brush size for `[` / `]`: about 15 % per press, at least 2 px, clamped to the prompt contract's range. */
export function steppedBrush(current: number, direction: 1 | -1, min: number, max: number): number {
  const step = Math.max(2, Math.round(current * 0.15))
  return Math.min(max, Math.max(min, current + direction * step))
}

/** Is the keyboard focus somewhere text goes? Shortcuts must never fire there. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || (target.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes((target as HTMLInputElement).type))
}

/** What a keydown means for the palette (null = not ours). Pure. */
export type PaletteKey = { type: 'tool'; tool: Tool } | { type: 'undo' } | { type: 'redo' } | { type: 'brush'; direction: 1 | -1 }
export function paletteKey(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>): PaletteKey | null {
  const mod = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()
  if (mod && !event.altKey) {
    if (key === 'z') return event.shiftKey ? { type: 'redo' } : { type: 'undo' }
    if (key === 'y') return { type: 'redo' }
    return null
  }
  if (mod || event.altKey) return null
  if (event.key === '[') return { type: 'brush', direction: -1 }
  if (event.key === ']') return { type: 'brush', direction: 1 }
  const tool = toolForKey(event.key)
  return tool === undefined ? null : { type: 'tool', tool }
}

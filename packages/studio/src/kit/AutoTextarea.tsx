// AutoTextarea: a prompt-style textarea that grows with its content up to a cap, then scrolls. Enter submits and
// Shift+Enter inserts a newline (or Cmd/Ctrl+Enter submits), never while an IME composition is open; pasted and
// dropped files reach callbacks. Composition handling follows the DSH composer (isComposing, keyCode 229 for Safari).
import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent, ClipboardEvent, DragEvent, KeyboardEvent, TextareaHTMLAttributes } from 'react'
import { cx } from './cx.ts'

export type AutoTextareaProps = {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  /** Enter (or Cmd/Ctrl+Enter with `submitOn="mod-enter"`) pressed outside an IME composition. */
  onSubmit?: (value: string, event: KeyboardEvent<HTMLTextAreaElement>) => void
  /** `enter`: Enter submits, Shift+Enter is a newline (default). `mod-enter`: Cmd/Ctrl+Enter submits, Enter is a newline. */
  submitOn?: 'enter' | 'mod-enter'
  /** Height cap in px before the field scrolls (default 336, the composer's cap). */
  maxHeight?: number
  /** Files pasted from the clipboard (screenshots, copied files); the paste is then not inserted as text. */
  onPasteFiles?: (files: File[], event: ClipboardEvent<HTMLTextAreaElement>) => void
  /** Files dropped on the field. While files are dragged over it, `data-dragging` is set. */
  onDropFiles?: (files: File[], event: DragEvent<HTMLTextAreaElement>) => void
  className?: string | undefined
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'defaultValue' | 'onSubmit' | 'className'>

const COMPOSITION_GRACE_MS = 40

export const AutoTextarea = forwardRef<HTMLTextAreaElement, AutoTextareaProps>(function AutoTextarea(
  {
    value, defaultValue = '', onValueChange, onSubmit, submitOn = 'enter', maxHeight = 336, onPasteFiles, onDropFiles, className,
    onChange, onKeyDown, onPaste, onDragEnter, onDragLeave, onDragOver, onDrop, onCompositionStart, onCompositionEnd, rows = 1, ...rest
  },
  forwardedRef,
) {
  const el = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(forwardedRef, () => el.current as HTMLTextAreaElement, [])
  const [inner, setInner] = useState(defaultValue)
  const text = value ?? inner
  const composing = useRef(false)
  const composedAt = useRef(0)
  const depth = useRef(0)
  const [dragging, setDragging] = useState(false)

  const fit = useCallback(() => {
    const node = el.current
    if (node === null) return
    node.style.height = 'auto'
    const full = node.scrollHeight
    node.style.height = `${Math.min(full, maxHeight)}px`
    node.style.overflowY = full > maxHeight ? 'auto' : 'hidden'
  }, [maxHeight])
  useLayoutEffect(fit, [fit, text])
  // Wrapping changes with the width, so re-fit when the field is resized.
  useEffect(() => {
    const node = el.current
    if (node === null || typeof ResizeObserver === 'undefined') return
    let width = node.clientWidth
    const observer = new ResizeObserver(() => { if (node.clientWidth !== width) { width = node.clientWidth; fit() } })
    observer.observe(node)
    return () => observer.disconnect()
  }, [fit])

  const files = (list: FileList | null | undefined): File[] => (list === null || list === undefined ? [] : [...list])

  return (
    <textarea
      ref={el}
      rows={rows}
      value={text}
      data-dragging={dragging ? '' : undefined}
      className={cx('dk-autotext', className)}
      {...rest}
      onChange={(event: ChangeEvent<HTMLTextAreaElement>) => {
        onChange?.(event)
        if (value === undefined) setInner(event.target.value)
        onValueChange?.(event.target.value)
      }}
      onCompositionStart={(event) => { composing.current = true; onCompositionStart?.(event) }}
      onCompositionEnd={(event) => { composing.current = false; composedAt.current = Date.now(); onCompositionEnd?.(event) }}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.defaultPrevented || event.key !== 'Enter' || onSubmit === undefined) return
        // The Enter that confirms an IME candidate must not submit: Chrome reports isComposing, Safari reports
        // keyCode 229 or fires compositionend just before the keydown.
        if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229 || Date.now() - composedAt.current < COMPOSITION_GRACE_MS) return
        const wanted = submitOn === 'enter' ? !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey : (event.ctrlKey || event.metaKey) && !event.shiftKey
        if (!wanted) return
        event.preventDefault()
        onSubmit(event.currentTarget.value, event)
      }}
      onPaste={(event) => {
        onPaste?.(event)
        const pasted = files(event.clipboardData?.files)
        if (event.defaultPrevented || onPasteFiles === undefined || pasted.length === 0) return
        event.preventDefault()
        onPasteFiles(pasted, event)
      }}
      onDragEnter={(event) => {
        onDragEnter?.(event)
        if (onDropFiles === undefined || !event.dataTransfer?.types.includes('Files')) return
        depth.current += 1
        setDragging(true)
      }}
      onDragLeave={(event) => {
        onDragLeave?.(event)
        if (depth.current === 0) return
        depth.current -= 1
        if (depth.current === 0) setDragging(false)
      }}
      onDragOver={(event) => {
        onDragOver?.(event)
        if (onDropFiles !== undefined && event.dataTransfer?.types.includes('Files')) event.preventDefault()
      }}
      onDrop={(event) => {
        onDrop?.(event)
        depth.current = 0
        setDragging(false)
        const dropped = files(event.dataTransfer?.files)
        if (event.defaultPrevented || onDropFiles === undefined || dropped.length === 0) return
        event.preventDefault()
        onDropFiles(dropped, event)
      }}
    />
  )
})

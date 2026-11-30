// Small dialogs of the Gallery: delete confirmation, a one-field name prompt (tag / collection), and the tag + collection filter picker.
import { useEffect, useState, type ReactElement } from 'react'
import { Button, Modal, Select, TextField } from '../../kit/index.js'
import { gt } from './i18n.js'

export function ConfirmDialog({ open, title, body, confirmLabel = gt('confirm'), busy = false, onConfirm, onClose }: {
  open: boolean; title: string; body?: string; confirmLabel?: string; busy?: boolean; onConfirm: () => void; onClose: () => void
}): ReactElement | null {
  return (
    <Modal
      open={open}
      onClose={() => { if (!busy) onClose() }}
      title={title}
      closeLabel={gt('close')}
      {...(body === undefined ? {} : { description: body })}
      className="svgal-dialog"
      footer={<><Button onClick={onClose} disabled={busy}>{gt('cancel')}</Button><Button variant="danger" onClick={onConfirm} disabled={busy} data-modal-autofocus data-confirm="">{busy ? gt('deleting') : confirmLabel}</Button></>}
    />
  )
}

export function NameDialog({ open, title, label, submitLabel, onSubmit, onClose }: {
  open: boolean; title: string; label: string; submitLabel: string; onSubmit: (value: string) => void; onClose: () => void
}): ReactElement | null {
  const [value, setValue] = useState('')
  useEffect(() => { if (open) setValue('') }, [open])
  const submit = (): void => { const v = value.trim(); if (v !== '') onSubmit(v) }
  return (
    <Modal open={open} onClose={onClose} title={title} closeLabel={gt('close')} className="svgal-dialog"
      footer={<><Button onClick={onClose}>{gt('cancel')}</Button><Button variant="primary" onClick={submit} disabled={value.trim() === ''}>{submitLabel}</Button></>}>
      <TextField label={label} data-modal-autofocus value={value} onChange={(event) => { setValue(event.target.value) }} onKeyDown={(event) => { if (event.key === 'Enter') submit() }} />
    </Modal>
  )
}

export function FilterDialog({ open, kind, tags, collections, tag, collection, onApply, onClose }: {
  open: boolean; kind: 'tag' | 'collection'
  tags: readonly { tag: string; count: number }[]; collections: readonly { id: string; name: string; count: number }[]
  tag: string; collection: string
  onApply: (patch: { tag?: string; collection?: string }) => void; onClose: () => void
}): ReactElement | null {
  const [t, setT] = useState(tag)
  const [c, setC] = useState(collection)
  useEffect(() => { if (open) { setT(tag); setC(collection) } }, [open, tag, collection])
  return (
    <Modal open={open} onClose={onClose} title={kind === 'tag' ? gt('tagFilterTitle') : gt('collectionFilterTitle')} closeLabel={gt('close')} className="svgal-dialog"
      footer={<><Button onClick={onClose}>{gt('cancel')}</Button><Button variant="primary" onClick={() => { onApply(kind === 'tag' ? { tag: t } : { collection: c }) }}>{gt('apply')}</Button></>}>
      {kind === 'tag'
        ? <Select label={gt('tagFilterTitle')} hideLabel value={t} onChange={setT} options={[{ value: '', label: gt('anyTag') }, ...tags.map((x) => ({ value: x.tag, label: `${x.tag} (${String(x.count)})` }))]} />
        : <Select label={gt('collectionFilterTitle')} hideLabel value={c} onChange={setC} options={[{ value: '', label: gt('anyCollection') }, ...collections.map((x) => ({ value: x.id, label: `${x.name} (${String(x.count)})` }))]} />}
    </Modal>
  )
}

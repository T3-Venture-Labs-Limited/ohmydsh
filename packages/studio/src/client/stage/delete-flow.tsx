// "Delete N results?" confirmation shared by the action row, the tile menu and the video player menu.
import { useCallback, useState, type ReactElement } from 'react'
import { Button, Modal } from '../../kit/index.js'
import type { AssetRecord } from '../workbench/types.js'
import type { MakeMode } from '../page/studio-store.js'
import { deleteAssets } from './actions.js'
import { ts } from './i18n.js'
import { toast } from './toast.js'

export function useDeleteFlow(mode: MakeMode, onDeleted?: (ids: string[]) => void): { ask: (assets: readonly AssetRecord[]) => void; dialog: ReactElement | null } {
  const [pending, setPending] = useState<readonly AssetRecord[] | undefined>()
  const [busy, setBusy] = useState(false)
  const ask = useCallback((assets: readonly AssetRecord[]) => { if (assets.length > 0) setPending(assets) }, [])
  const confirm = async (): Promise<void> => {
    if (pending === undefined) return
    setBusy(true)
    const ids = pending.map((a) => a.id)
    const failed = await deleteAssets(mode, ids)
    setBusy(false); setPending(undefined)
    if (failed.length > 0) toast(ts('deleteFailed'), 'error'); else toast(ts('deleted'))
    onDeleted?.(ids.filter((id) => !failed.includes(id)))
  }
  const what = pending === undefined ? '' : pending.length === 1 ? ts('deleteOne') : ts('deleteMany', { n: pending.length })
  const dialog = pending === undefined ? null : (
    <Modal
      open onClose={() => { if (!busy) setPending(undefined) }} title={ts('deleteTitle', { n: what })} closeLabel={ts('close')} description={ts('deleteBody')} className="svs-confirm"
      footer={<>
        <Button size="sm" onClick={() => { setPending(undefined) }} disabled={busy}>{ts('cancel')}</Button>
        <Button size="sm" variant="danger" data-modal-autofocus="" disabled={busy} onClick={() => { void confirm() }}>{ts('deleteConfirm')}</Button>
      </>}
    />
  )
  return { ask, dialog }
}

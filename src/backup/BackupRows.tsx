import { ArchiveRestore, LoaderCircle, Save } from 'lucide-react'
import { useState } from 'react'
import { confirmDialog } from '../app/dialogs'
import { useT } from '../i18n'
import { errorMessage, formatDate, formatSize } from '../lib/format'
import { Row } from '../settings/parts'
import { useSettings } from '../stores/settings'
import { toast } from '../stores/toasts'
import { createBackup, openBackup, restoreBackup } from './backup'
import { summarize } from './format'

/** Rows of the Settings section «Backup»: create a backup of the library and restore one. */
export function BackupRows() {
  const t = useT().backup
  const lastBackupAt = useSettings((s) => s.lastBackupAt)
  const [busy, setBusy] = useState<'create' | 'restore' | null>(null)
  const [progress, setProgress] = useState<number | null>(null)

  const run = async (kind: 'create' | 'restore', task: () => Promise<void>) => {
    setBusy(kind)
    setProgress(null)
    try {
      await task()
    } catch (e) {
      console.error(e)
      toast(errorMessage(e), 'error', 8000)
    } finally {
      setBusy(null)
      setProgress(null)
    }
  }

  const create = () =>
    run('create', async () => {
      const saved = await createBackup(setProgress)
      if (saved) toast(saved.skipped ? t.savedWithMissing(saved.skipped) : t.saved, saved.skipped ? 'info' : 'success')
    })

  const restore = () =>
    run('restore', async () => {
      const opened = await openBackup()
      if (!opened) return
      const { books, notes, collections } = summarize(opened.data)
      const ok = await confirmDialog({
        title: t.restoreTitle,
        message: t.restoreMessage({
          date: opened.data.createdAt ? formatDate(opened.data.createdAt) : '—',
          version: opened.data.appVersion || '?',
          books,
          notes,
          collections,
          size: formatSize(opened.bytes),
        }),
        confirmLabel: t.restoreConfirm,
      })
      if (!ok) return
      setProgress(0)
      const { booksAdded } = await restoreBackup(opened, setProgress)
      toast(t.restored(booksAdded), 'success')
    })

  return (
    <>
      <p className="px-5 pt-1 pb-3 text-[12px] leading-snug text-muted">{t.intro}</p>
      <Row label={t.createLabel} hint={lastBackupAt ? t.lastBackup(formatDate(lastBackupAt)) : t.neverBackedUp}>
        <button className="btn shrink-0" disabled={busy !== null} onClick={() => void create()}>
          {busy === 'create' ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
          {t.create}
        </button>
      </Row>
      <Row label={t.restoreLabel} hint={t.restoreHint}>
        <button className="btn shrink-0" disabled={busy !== null} onClick={() => void restore()}>
          {busy === 'restore' ? <LoaderCircle size={14} className="animate-spin" /> : <ArchiveRestore size={14} />}
          {t.restore}
        </button>
      </Row>
      {busy && (
        <div className="px-5 py-3.5" role="status">
          <div className="h-1.5 overflow-hidden rounded-full bg-hover">
            <div
              className="h-full rounded-full bg-accent transition-[width]"
              style={{ width: `${Math.round((progress ?? 0.04) * 100)}%`, backgroundImage: 'var(--gradient-primary)' }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-subtle">{busy === 'create' ? t.creating : t.restoring}</p>
        </div>
      )}
    </>
  )
}

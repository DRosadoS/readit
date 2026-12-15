import { getVersion } from '@tauri-apps/api/app'
import { Channel, invoke } from '@tauri-apps/api/core'
import { execute, now, select, uid } from '../db/client'
import type { Annotation, Book, Collection, CollectionBook, ReadingSession } from '../db/types'
import { useLibrary } from '../stores/library'
import { useSettings } from '../stores/settings'
import {
  backupFiles,
  buildBackup,
  parseBackup,
  planRestore,
  type BackupData,
  type RestorePlan,
  type SettingRow,
} from './format'

export type OnProgress = (fraction: number) => void

const progressChannel = (onProgress: OnProgress) => {
  const channel = new Channel<{ done: number; total: number }>()
  channel.onmessage = ({ done, total }) => onProgress(total ? Math.min(1, done / total) : 1)
  return channel
}

/** A backup file the user picked, already read and checked. */
export interface OpenedBackup {
  path: string
  data: BackupData
  files: number
  bytes: number
}

export interface SavedBackup {
  path: string
  files: number
  bytes: number
  skipped: number
}

const pad = (n: number) => String(n).padStart(2, '0')

function defaultName(at: Date) {
  return `ReadIt-backup-${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}.readitbackup`
}

/** Asks where to save and writes a backup of the whole library. Returns null if the user cancels. */
export async function createBackup(onProgress: OnProgress): Promise<SavedBackup | null> {
  const [books, annotations, collections, collectionBooks, sessions, settings] = await Promise.all([
    select<Book>('SELECT * FROM books ORDER BY added_at'),
    select<Annotation>('SELECT * FROM annotations ORDER BY created_at'),
    select<Collection>('SELECT * FROM collections ORDER BY sort_order'),
    select<CollectionBook>('SELECT * FROM collection_books'),
    select<ReadingSession>('SELECT * FROM reading_sessions ORDER BY started_at'),
    select<SettingRow>('SELECT key, value FROM settings'),
  ])
  const at = now()
  const data = buildBackup({ books, annotations, collections, collectionBooks, sessions, settings }, await getVersion(), at)
  const saved = await invoke<SavedBackup | null>('create_backup', {
    data: JSON.stringify(data),
    files: backupFiles(data),
    defaultName: defaultName(new Date(at)),
    onProgress: progressChannel(onProgress),
  })
  if (saved) useSettings.getState().set('lastBackupAt', at)
  return saved
}

/** Asks for a backup file and reads it, without changing anything. Returns null if the user cancels. */
export async function openBackup(): Promise<OpenedBackup | null> {
  const opened = await invoke<{ path: string; data: string; files: number; bytes: number } | null>('open_backup')
  if (!opened) return null
  return { path: opened.path, data: parseBackup(opened.data), files: opened.files, bytes: opened.bytes }
}

/**
 * Inserts rows in chunks, ignoring the ones that already exist.
 * Table and column names are constants of this module, never user input.
 */
async function insertRows<T extends object>(table: string, columns: (keyof T & string)[], list: T[]) {
  const perStatement = Math.max(1, Math.floor(500 / columns.length))
  for (let i = 0; i < list.length; i += perStatement) {
    const chunk = list.slice(i, i + perStatement)
    const params = chunk.flatMap((row) => columns.map((c) => (row as Record<string, unknown>)[c] ?? null))
    const values = chunk
      .map((_, r) => `(${columns.map((_, c) => `$${r * columns.length + c + 1}`).join(', ')})`)
      .join(', ')
    await execute(`INSERT OR IGNORE INTO ${table} (${columns.join(', ')}) VALUES ${values}`, params)
  }
}

/** Order matters: books and collections first, because the rest refer to them. */
export async function applyPlan(plan: RestorePlan) {
  await insertRows<Book>(
    'books',
    ['id', 'hash', 'title', 'author', 'language', 'publisher', 'description', 'format', 'file_path', 'cover_path', 'added_at', 'last_opened_at', 'progress', 'location_cfi', 'status', 'finished_at'],
    plan.newBooks,
  )
  await insertRows<Collection>('collections', ['id', 'name', 'sort_order', 'created_at'], plan.newCollections)
  await insertRows<Annotation>(
    'annotations',
    ['id', 'book_id', 'kind', 'cfi', 'color', 'style', 'text', 'note', 'chapter', 'created_at', 'updated_at'],
    plan.annotations,
  )
  await insertRows<CollectionBook>('collection_books', ['collection_id', 'book_id', 'added_at'], plan.collectionBooks)
  await insertRows<ReadingSession>(
    'reading_sessions',
    ['id', 'book_id', 'started_at', 'ended_at', 'seconds', 'start_fraction', 'end_fraction'],
    plan.sessions,
  )
  for (const u of plan.progressUpdates) {
    await execute(
      'UPDATE books SET progress = $1, location_cfi = $2, status = $3, finished_at = $4, last_opened_at = $5 WHERE id = $6',
      [u.progress, u.location_cfi, u.status, u.finished_at, u.last_opened_at, u.id],
    )
  }
  for (const s of plan.settings) {
    await execute('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
      s.key,
      s.value,
    ])
  }
}

export interface RestoreSummary {
  booksAdded: number
}

/**
 * Adds what the backup has and the library lacks: first the files of the books, then the database rows.
 * Nothing is removed or overwritten, so it is safe to run again if it gets interrupted.
 */
export async function restoreBackup(opened: OpenedBackup, onProgress: OnProgress): Promise<RestoreSummary> {
  await invoke('restore_backup_files', { path: opened.path, onProgress: progressChannel(onProgress) })

  const [books, collections] = await Promise.all([
    select<Pick<Book, 'id' | 'hash' | 'last_opened_at'>>('SELECT id, hash, last_opened_at FROM books'),
    select<Pick<Collection, 'id' | 'name'>>('SELECT id, name FROM collections'),
  ])
  const plan = planRestore(opened.data, { books, collections, catalogLinks: useSettings.getState().catalogLinks }, uid)
  await applyPlan(plan)

  await Promise.all([useLibrary.getState().load(), useSettings.getState().load()])
  return { booksAdded: plan.newBooks.length }
}

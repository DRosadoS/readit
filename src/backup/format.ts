import type { Annotation, Book, Collection, CollectionBook, ReadingSession } from '../db/types'

/** Version of the file layout. A backup with a higher one was made by a newer ReadIt. */
export const BACKUP_FORMAT = 1

/** Setting that is never restored: it says when *this* computer last made a backup. */
const LOCAL_ONLY_SETTINGS = new Set(['lastBackupAt'])

export interface SettingRow {
  key: string
  /** JSON, exactly as the settings table stores it. */
  value: string
}

/** Contents of `data.json` inside a backup: every table of the database. Paths are relative. */
export interface BackupData {
  app: 'readit'
  format: number
  appVersion: string
  createdAt: number
  books: Book[]
  annotations: Annotation[]
  collections: Collection[]
  collectionBooks: CollectionBook[]
  sessions: ReadingSession[]
  settings: SettingRow[]
}

export type BackupTables = Pick<BackupData, 'books' | 'annotations' | 'collections' | 'collectionBooks' | 'sessions' | 'settings'>

export const buildBackup = (tables: BackupTables, appVersion: string, createdAt: number): BackupData => ({
  app: 'readit',
  format: BACKUP_FORMAT,
  appVersion,
  createdAt,
  ...tables,
})

/** Books and covers a backup needs, as the relative paths the database stores. */
export function backupFiles(data: Pick<BackupData, 'books'>): string[] {
  const files = new Set<string>()
  for (const b of data.books) {
    files.add(b.file_path)
    if (b.cover_path) files.add(b.cover_path)
  }
  return [...files]
}

export function summarize(data: BackupData) {
  return {
    books: data.books.length,
    notes: data.annotations.length,
    collections: data.collections.length,
  }
}

/* ---------- Reading a backup ---------- */

const invalid = () => new Error('ERR:invalid_backup')

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const text = (x: unknown): string | null => (typeof x === 'string' ? x : null)
const nonEmpty = (x: unknown): string | null => (typeof x === 'string' && x !== '' ? x : null)
const int = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const oneOf = <T extends string>(x: unknown, values: readonly T[]): T | null => (values.includes(x as T) ? (x as T) : null)
const rows = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.filter(isObject) : [])

// The same rules as the Rust side (files::split_library_path): only plain file names in two folders
const relativePath = (folder: string, x: unknown): string | null =>
  typeof x === 'string' && new RegExp(`^${folder}/(?!\\.)[A-Za-z0-9._-]+$`).test(x) && !x.endsWith('.part') ? x : null

const STATUSES = ['none', 'want', 'reading', 'finished'] as const
const KINDS = ['highlight', 'bookmark'] as const
const COLORS = ['yellow', 'green', 'blue', 'pink', 'purple'] as const
const STYLES = ['highlight', 'underline'] as const

function readBook(r: Record<string, unknown>): Book | null {
  const id = nonEmpty(r.id)
  const hash = nonEmpty(r.hash)
  const title = text(r.title)
  const format = nonEmpty(r.format)
  const file_path = relativePath('library', r.file_path)
  if (!id || !hash || title === null || !format || !file_path) return null
  return {
    id,
    hash,
    title,
    author: text(r.author) ?? '',
    language: text(r.language),
    publisher: text(r.publisher),
    description: text(r.description),
    format,
    file_path,
    cover_path: relativePath('covers', r.cover_path),
    added_at: int(r.added_at) ?? 0,
    last_opened_at: int(r.last_opened_at),
    progress: Math.min(1, Math.max(0, int(r.progress) ?? 0)),
    location_cfi: text(r.location_cfi),
    status: oneOf(r.status, STATUSES) ?? 'none',
    finished_at: int(r.finished_at),
  }
}

function readAnnotation(r: Record<string, unknown>): Annotation | null {
  const id = nonEmpty(r.id)
  const book_id = nonEmpty(r.book_id)
  const kind = oneOf(r.kind, KINDS)
  const cfi = nonEmpty(r.cfi)
  if (!id || !book_id || !kind || !cfi) return null
  return {
    id,
    book_id,
    kind,
    cfi,
    color: oneOf(r.color, COLORS),
    style: oneOf(r.style, STYLES),
    text: text(r.text),
    note: text(r.note),
    chapter: text(r.chapter),
    created_at: int(r.created_at) ?? 0,
    updated_at: int(r.updated_at) ?? 0,
  }
}

function readCollection(r: Record<string, unknown>): Collection | null {
  const id = nonEmpty(r.id)
  const name = nonEmpty(r.name)
  return id && name ? { id, name, sort_order: int(r.sort_order) ?? 0, created_at: int(r.created_at) ?? 0 } : null
}

function readCollectionBook(r: Record<string, unknown>): CollectionBook | null {
  const collection_id = nonEmpty(r.collection_id)
  const book_id = nonEmpty(r.book_id)
  return collection_id && book_id ? { collection_id, book_id, added_at: int(r.added_at) ?? 0 } : null
}

function readSession(r: Record<string, unknown>): ReadingSession | null {
  const id = nonEmpty(r.id)
  const started_at = int(r.started_at)
  const ended_at = int(r.ended_at)
  if (!id || started_at === null || ended_at === null) return null
  return {
    id,
    book_id: nonEmpty(r.book_id),
    started_at,
    ended_at,
    seconds: Math.max(0, int(r.seconds) ?? 0),
    start_fraction: int(r.start_fraction),
    end_fraction: int(r.end_fraction),
  }
}

function readSetting(r: Record<string, unknown>): SettingRow | null {
  const key = nonEmpty(r.key)
  const value = text(r.value)
  return key && value !== null ? { key, value } : null
}

const readAll = <T>(x: unknown, read: (r: Record<string, unknown>) => T | null): T[] =>
  rows(x).flatMap((r) => {
    const item = read(r)
    return item ? [item] : []
  })

/** Parses and checks the `data.json` of a backup. Rows that don't make sense are dropped. */
export function parseBackup(json: string): BackupData {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw invalid()
  }
  if (!isObject(raw) || raw.app !== 'readit') throw invalid()
  const format = int(raw.format)
  if (format === null || format < 1) throw invalid()
  if (format > BACKUP_FORMAT) throw new Error('ERR:backup_newer')
  return {
    app: 'readit',
    format,
    appVersion: text(raw.appVersion) ?? '',
    createdAt: int(raw.createdAt) ?? 0,
    books: readAll(raw.books, readBook),
    annotations: readAll(raw.annotations, readAnnotation),
    collections: readAll(raw.collections, readCollection),
    collectionBooks: readAll(raw.collectionBooks, readCollectionBook),
    sessions: readAll(raw.sessions, readSession),
    settings: readAll(raw.settings, readSetting),
  }
}

/* ---------- Merging a backup into the current library ---------- */

export interface LocalState {
  books: Pick<Book, 'id' | 'hash' | 'last_opened_at'>[]
  collections: Pick<Collection, 'id' | 'name'>[]
  /** `catalogLinks` setting: catalog entry → id of the book downloaded from it. */
  catalogLinks: Record<string, string>
}

export type ProgressUpdate = Pick<Book, 'id' | 'progress' | 'location_cfi' | 'status' | 'finished_at' | 'last_opened_at'>

export interface RestorePlan {
  newBooks: Book[]
  /** Books already in the library whose backed-up reading position is more recent. */
  progressUpdates: ProgressUpdate[]
  newCollections: Collection[]
  annotations: Annotation[]
  collectionBooks: CollectionBook[]
  sessions: ReadingSession[]
  settings: SettingRow[]
}

/**
 * Works out what a backup adds to the current library. It never removes or replaces anything:
 * - a book is "the same" when its file hash matches; the library's copy stays, but takes the backup's
 *   reading position if that one is more recent;
 * - collections with the same name are merged;
 * - rows that already exist (same id) are left as they are;
 * - settings come from the backup.
 */
export function planRestore(data: BackupData, local: LocalState, newId: () => string): RestorePlan {
  const bookByHash = new Map(local.books.map((b) => [b.hash, b]))
  const usedBookIds = new Set(local.books.map((b) => b.id))
  const bookIds = new Map<string, string>() // book id in the backup → id in the library
  const newBooks: Book[] = []
  const progressUpdates: ProgressUpdate[] = []

  for (const book of data.books) {
    const existing = bookByHash.get(book.hash)
    if (existing) {
      bookIds.set(book.id, existing.id)
      if ((book.last_opened_at ?? 0) > (existing.last_opened_at ?? 0)) {
        progressUpdates.push({
          id: existing.id,
          progress: book.progress,
          location_cfi: book.location_cfi,
          status: book.status,
          finished_at: book.finished_at,
          last_opened_at: book.last_opened_at,
        })
      }
      continue
    }
    const id = usedBookIds.has(book.id) ? newId() : book.id
    usedBookIds.add(id)
    bookIds.set(book.id, id)
    const added = { ...book, id }
    bookByHash.set(book.hash, added)
    newBooks.push(added)
  }

  const collectionByName = new Map(local.collections.map((c) => [c.name.toLowerCase(), c.id]))
  const collectionIds = new Map<string, string>()
  const newCollections: Collection[] = []
  for (const collection of data.collections) {
    const sameName = collectionByName.get(collection.name.toLowerCase())
    if (sameName) {
      collectionIds.set(collection.id, sameName)
      continue
    }
    collectionIds.set(collection.id, collection.id)
    collectionByName.set(collection.name.toLowerCase(), collection.id)
    newCollections.push({ ...collection, sort_order: local.collections.length + newCollections.length })
  }

  const annotations = data.annotations.flatMap((a) => {
    const book_id = bookIds.get(a.book_id)
    return book_id ? [{ ...a, book_id }] : []
  })
  const collectionBooks = data.collectionBooks.flatMap((m) => {
    const collection_id = collectionIds.get(m.collection_id)
    const book_id = bookIds.get(m.book_id)
    return collection_id && book_id ? [{ ...m, collection_id, book_id }] : []
  })
  // Sessions of a book that isn't in the backup stay, as time read, without a book
  const sessions = data.sessions.map((s) => ({ ...s, book_id: s.book_id ? (bookIds.get(s.book_id) ?? null) : null }))

  const settings = data.settings.flatMap((s): SettingRow[] => {
    if (LOCAL_ONLY_SETTINGS.has(s.key)) return []
    if (s.key !== 'catalogLinks') return [s]
    try {
      const links = JSON.parse(s.value) as unknown
      if (!isObject(links)) return []
      const merged = { ...local.catalogLinks }
      for (const [entry, bookId] of Object.entries(links)) {
        const id = typeof bookId === 'string' ? bookIds.get(bookId) : undefined
        if (id) merged[entry] = id
      }
      return [{ key: s.key, value: JSON.stringify(merged) }]
    } catch {
      return []
    }
  })

  return { newBooks, progressUpdates, newCollections, annotations, collectionBooks, sessions, settings }
}

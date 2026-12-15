import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyPlan } from './backup'
import { buildBackup, parseBackup, planRestore, type BackupData } from './format'

// The real schema and migrations, in a real SQLite, with foreign keys on like the app has them
let db: DatabaseSync
vi.mock('../db/client', () => ({
  // The plugin's "$1" placeholders are "?1" in node:sqlite
  execute: async (sql: string, params: unknown[] = []) => void db.prepare(sql.replace(/\$(\d+)/g, '?$1')).run(...(params as never[])),
  select: async (sql: string, params: unknown[] = []) => db.prepare(sql.replace(/\$(\d+)/g, '?$1')).all(...(params as never[])),
  now: () => 0,
  uid: () => 'generated',
}))

const migration = (name: string) => readFileSync(`src-tauri/migrations/${name}`, 'utf8')
const all = (sql: string) => db.prepare(sql).all() as Record<string, unknown>[]

const addBook = (id: string, hash: string, opened: number | null, progress = 0) =>
  db
    .prepare(
      `INSERT INTO books (id, hash, title, format, file_path, cover_path, added_at, last_opened_at, progress)
       VALUES (?, ?, ?, 'epub', ?, NULL, 1, ?, ?)`,
    )
    .run(id, hash, `Book ${id}`, `library/${hash}.epub`, opened, progress)

const backupWith = (over: Partial<BackupData> = {}): BackupData =>
  parseBackup(
    JSON.stringify({
      ...buildBackup(
        {
          books: [
            { id: 'b-new', hash: 'hash-new', title: 'New book', author: "O'Brien", language: 'en', publisher: null, description: 'It said "hi"; DROP TABLE books;--', format: 'epub', file_path: 'library/hash-new.epub', cover_path: 'covers/b-new.jpg', added_at: 5, last_opened_at: 50, progress: 0.5, location_cfi: 'epubcfi(/6/2)', status: 'reading', finished_at: null },
            { id: 'b-old', hash: 'hash-shared', title: 'Shared book', author: '', language: null, publisher: null, description: null, format: 'epub', file_path: 'library/hash-shared.epub', cover_path: null, added_at: 1, last_opened_at: 900, progress: 0.9, location_cfi: 'epubcfi(/6/9)', status: 'finished', finished_at: 900 },
          ],
          annotations: [
            { id: 'a1', book_id: 'b-new', kind: 'highlight', cfi: 'epubcfi(/6/2!/4)', color: 'pink', style: 'underline', text: 'a quote', note: 'my note', chapter: 'Chapter 1', created_at: 1, updated_at: 2 },
            { id: 'a2', book_id: 'b-old', kind: 'bookmark', cfi: 'epubcfi(/6/9)', color: null, style: null, text: null, note: null, chapter: null, created_at: 3, updated_at: 3 },
          ],
          collections: [{ id: 'c1', name: 'Favourites', sort_order: 0, created_at: 1 }],
          collectionBooks: [
            { collection_id: 'c1', book_id: 'b-new', added_at: 1 },
            { collection_id: 'c1', book_id: 'b-old', added_at: 1 },
          ],
          sessions: [
            { id: 's1', book_id: 'b-new', started_at: 10, ended_at: 70, seconds: 60, start_fraction: 0, end_fraction: 0.1 },
            { id: 's2', book_id: null, started_at: 80, ended_at: 90, seconds: 10, start_fraction: null, end_fraction: null },
          ],
          settings: [
            { key: 'language', value: '"es"' },
            { key: 'lastBackupAt', value: '123' },
            { key: 'catalogLinks', value: '{"gutenberg:84":"b-old"}' },
          ],
        },
        '0.6.0',
        1,
      ),
      ...over,
    }),
  )

async function restore(data: BackupData) {
  const local = {
    books: all('SELECT id, hash, last_opened_at FROM books') as never,
    collections: all('SELECT id, name FROM collections') as never,
    catalogLinks: {},
  }
  const plan = planRestore(data, local, () => 'generated')
  await applyPlan(plan)
  return plan
}

beforeEach(() => {
  db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(migration('001_init.sql'))
  db.exec(migration('002_relative_paths.sql'))
})

describe('restoring a backup into a real database', () => {
  it('fills an empty library', async () => {
    await restore(backupWith())
    expect(all('SELECT id, hash, author, description, cover_path, status FROM books ORDER BY id')).toEqual([
      { id: 'b-new', hash: 'hash-new', author: "O'Brien", description: 'It said "hi"; DROP TABLE books;--', cover_path: 'covers/b-new.jpg', status: 'reading' },
      { id: 'b-old', hash: 'hash-shared', author: '', description: null, cover_path: null, status: 'finished' },
    ])
    expect(all('SELECT id, book_id, kind, color, style, note FROM annotations ORDER BY id')).toEqual([
      { id: 'a1', book_id: 'b-new', kind: 'highlight', color: 'pink', style: 'underline', note: 'my note' },
      { id: 'a2', book_id: 'b-old', kind: 'bookmark', color: null, style: null, note: null },
    ])
    expect(all('SELECT name, sort_order FROM collections')).toEqual([{ name: 'Favourites', sort_order: 0 }])
    expect(all('SELECT book_id FROM collection_books ORDER BY book_id')).toEqual([{ book_id: 'b-new' }, { book_id: 'b-old' }])
    expect(all('SELECT id, book_id FROM reading_sessions ORDER BY id')).toEqual([{ id: 's1', book_id: 'b-new' }, { id: 's2', book_id: null }])
    // The date of the last backup belongs to the computer that made it
    expect(all('SELECT key FROM settings ORDER BY key')).toEqual([{ key: 'catalogLinks' }, { key: 'language' }])
  })

  it('can run twice without duplicating anything', async () => {
    await restore(backupWith())
    const counts = () => ['books', 'annotations', 'collections', 'collection_books', 'reading_sessions', 'settings'].map((t) => all(`SELECT COUNT(*) AS n FROM ${t}`)[0].n)
    const first = counts()
    await restore(backupWith())
    expect(counts()).toEqual(first)
  })

  it('adds to a library that already has books, keeping what is there', async () => {
    addBook('local-shared', 'hash-shared', 100, 0.2)
    db.prepare("INSERT INTO annotations (id, book_id, kind, cfi, created_at, updated_at) VALUES ('mine', 'local-shared', 'highlight', 'x', 1, 1)").run()
    db.prepare("INSERT INTO collections (id, name, sort_order, created_at) VALUES ('mine-c', 'favourites', 0, 1)").run()

    await restore(backupWith())

    expect(all('SELECT id FROM books ORDER BY id')).toEqual([{ id: 'b-new' }, { id: 'local-shared' }])
    // The backup was more recent for the shared book: its position and status come along
    expect(all("SELECT progress, status, last_opened_at FROM books WHERE id = 'local-shared'")).toEqual([{ progress: 0.9, status: 'finished', last_opened_at: 900 }])
    expect(all("SELECT id, book_id FROM annotations ORDER BY id")).toEqual([
      { id: 'a1', book_id: 'b-new' },
      { id: 'a2', book_id: 'local-shared' },
      { id: 'mine', book_id: 'local-shared' },
    ])
    // Same name, other case: merged, not duplicated
    expect(all('SELECT id FROM collections')).toEqual([{ id: 'mine-c' }])
    expect(all('SELECT DISTINCT collection_id FROM collection_books')).toEqual([{ collection_id: 'mine-c' }])
    expect(JSON.parse((all("SELECT value FROM settings WHERE key = 'catalogLinks'")[0] as { value: string }).value)).toEqual({ 'gutenberg:84': 'local-shared' })
  })

  it('keeps the library position when it is the more recent one', async () => {
    addBook('local-shared', 'hash-shared', 5000, 0.33)
    await restore(backupWith())
    expect(all("SELECT progress FROM books WHERE id = 'local-shared'")).toEqual([{ progress: 0.33 }])
  })

  it('restores large libraries in chunks', async () => {
    const base = backupWith()
    const annotations = Array.from({ length: 1200 }, (_, i) => ({ ...base.annotations[0], id: `bulk-${i}` }))
    await restore({ ...base, annotations })
    expect(all('SELECT COUNT(*) AS n FROM annotations')[0].n).toBe(1200)
  })
})

import { describe, expect, it } from 'vitest'
import type { Annotation, Book, Collection, ReadingSession } from '../db/types'
import { backupFiles, buildBackup, parseBackup, planRestore, summarize, type BackupData, type LocalState } from './format'

const book = (over: Partial<Book> = {}): Book => ({
  id: 'b1',
  hash: 'h1',
  title: 'Dune',
  author: 'Frank Herbert',
  language: 'en',
  publisher: null,
  description: null,
  format: 'epub',
  file_path: 'library/h1.epub',
  cover_path: 'covers/b1.jpg',
  added_at: 100,
  last_opened_at: 500,
  progress: 0.4,
  location_cfi: 'epubcfi(/6/8)',
  status: 'reading',
  finished_at: null,
  ...over,
})

const note = (over: Partial<Annotation> = {}): Annotation => ({
  id: 'a1',
  book_id: 'b1',
  kind: 'highlight',
  cfi: 'epubcfi(/6/8!/4/2)',
  color: 'yellow',
  style: 'highlight',
  text: 'Fear is the mind-killer',
  note: null,
  chapter: null,
  created_at: 1,
  updated_at: 1,
  ...over,
})

const collection = (over: Partial<Collection> = {}): Collection => ({ id: 'c1', name: 'Sci-fi', sort_order: 0, created_at: 1, ...over })

const session = (over: Partial<ReadingSession> = {}): ReadingSession => ({
  id: 's1',
  book_id: 'b1',
  started_at: 1000,
  ended_at: 2000,
  seconds: 60,
  start_fraction: 0.1,
  end_fraction: 0.2,
  ...over,
})

const backup = (over: Partial<BackupData> = {}): BackupData => ({
  ...buildBackup(
    {
      books: [book()],
      annotations: [note()],
      collections: [collection()],
      collectionBooks: [{ collection_id: 'c1', book_id: 'b1', added_at: 1 }],
      sessions: [session()],
      settings: [
        { key: 'language', value: '"es"' },
        { key: 'lastBackupAt', value: '999' },
        { key: 'catalogLinks', value: '{"gutenberg:84":"b1"}' },
      ],
    },
    '0.6.0',
    1_000,
  ),
  ...over,
})

const empty: LocalState = { books: [], collections: [], catalogLinks: {} }
let counter = 0
const newId = () => `new-${++counter}`

describe('backup file', () => {
  it('lists the books and covers once each', () => {
    const files = backupFiles({ books: [book(), book({ id: 'b2', hash: 'h2', file_path: 'library/h2.epub', cover_path: null })] })
    expect(files).toEqual(['library/h1.epub', 'covers/b1.jpg', 'library/h2.epub'])
  })

  it('survives a round trip through JSON', () => {
    const data = backup()
    expect(parseBackup(JSON.stringify(data))).toEqual(data)
    expect(summarize(data)).toEqual({ books: 1, notes: 1, collections: 1 })
  })

  it('refuses what is not a ReadIt backup', () => {
    for (const bad of ['', 'not json', '[]', '{}', '{"app":"other","format":1}', '{"app":"readit"}']) {
      expect(() => parseBackup(bad), bad).toThrow('ERR:invalid_backup')
    }
  })

  it('refuses backups from a newer version', () => {
    expect(() => parseBackup(JSON.stringify({ ...backup(), format: 99 }))).toThrow('ERR:backup_newer')
  })

  it('drops rows that are damaged or point outside the library', () => {
    const raw = JSON.stringify({
      ...backup(),
      books: [
        book(),
        book({ id: 'x1', file_path: '../../Windows/evil.epub' }),
        book({ id: 'x2', file_path: 'C:\\Users\\me\\library\\x.epub' }),
        book({ id: 'x3', file_path: 'library/sub/x.epub' }),
        book({ id: 'x4', file_path: 'library/.hidden' }),
        { id: 'x5' },
        'nonsense',
      ],
      annotations: [note(), { id: 'a2', book_id: 'b1', kind: 'sticker', cfi: 'x' }],
    })
    const data = parseBackup(raw)
    expect(data.books.map((b) => b.id)).toEqual(['b1'])
    expect(data.annotations.map((a) => a.id)).toEqual(['a1'])
  })

  it('does not trust a cover path outside the covers folder', () => {
    const data = parseBackup(JSON.stringify(backup({ books: [book({ cover_path: '../../x.jpg' })] })))
    expect(data.books[0].cover_path).toBeNull()
  })
})

describe('restoring into an empty library', () => {
  it('brings everything back', () => {
    const plan = planRestore(backup(), empty, newId)
    expect(plan.newBooks).toEqual([book()])
    expect(plan.annotations).toEqual([note()])
    expect(plan.newCollections).toEqual([collection()])
    expect(plan.collectionBooks).toEqual([{ collection_id: 'c1', book_id: 'b1', added_at: 1 }])
    expect(plan.sessions).toEqual([session()])
    expect(plan.progressUpdates).toEqual([])
  })

  it('keeps the settings, except the date of the last backup of the other computer', () => {
    const keys = planRestore(backup(), empty, newId).settings.map((s) => s.key)
    expect(keys).toEqual(['language', 'catalogLinks'])
  })
})

describe('restoring into a library that already has books', () => {
  it('recognizes the same book by its hash and moves its notes to the local copy', () => {
    const local: LocalState = { ...empty, books: [{ id: 'local-1', hash: 'h1', last_opened_at: 900 }] }
    const plan = planRestore(backup(), local, newId)
    expect(plan.newBooks).toEqual([])
    expect(plan.annotations[0].book_id).toBe('local-1')
    expect(plan.collectionBooks[0].book_id).toBe('local-1')
    expect(plan.sessions[0].book_id).toBe('local-1')
    // The library's copy was read more recently: its position stays
    expect(plan.progressUpdates).toEqual([])
  })

  it('takes the reading position of the backup when it is more recent', () => {
    const local: LocalState = { ...empty, books: [{ id: 'local-1', hash: 'h1', last_opened_at: 100 }] }
    expect(planRestore(backup(), local, newId).progressUpdates).toEqual([
      { id: 'local-1', progress: 0.4, location_cfi: 'epubcfi(/6/8)', status: 'reading', finished_at: null, last_opened_at: 500 },
    ])
    const neverOpened: LocalState = { ...empty, books: [{ id: 'local-1', hash: 'h1', last_opened_at: null }] }
    expect(planRestore(backup(), neverOpened, newId).progressUpdates).toHaveLength(1)
  })

  it('gives a new id to a book whose id is already used by a different one', () => {
    counter = 0
    const local: LocalState = { ...empty, books: [{ id: 'b1', hash: 'other-hash', last_opened_at: null }] }
    const plan = planRestore(backup(), local, newId)
    expect(plan.newBooks.map((b) => b.id)).toEqual(['new-1'])
    expect(plan.annotations[0].book_id).toBe('new-1')
  })

  it('merges collections by name, ignoring case', () => {
    const local: LocalState = { ...empty, collections: [{ id: 'mine', name: 'SCI-FI' }, { id: 'other', name: 'Poetry' }] }
    const plan = planRestore(backup(), local, newId)
    expect(plan.newCollections).toEqual([])
    expect(plan.collectionBooks[0].collection_id).toBe('mine')
  })

  it('adds new collections after the existing ones', () => {
    const local: LocalState = { ...empty, collections: [{ id: 'x', name: 'Poetry' }] }
    expect(planRestore(backup(), local, newId).newCollections[0].sort_order).toBe(1)
  })

  it('maps the catalog links to the library ids and keeps the existing ones', () => {
    const local: LocalState = {
      books: [{ id: 'local-1', hash: 'h1', last_opened_at: 900 }],
      collections: [],
      catalogLinks: { 'gutenberg:1': 'local-9' },
    }
    const links = planRestore(backup(), local, newId).settings.find((s) => s.key === 'catalogLinks')!
    expect(JSON.parse(links.value)).toEqual({ 'gutenberg:1': 'local-9', 'gutenberg:84': 'local-1' })
  })

  it('drops what depends on a book that is not in the backup, but keeps the reading time', () => {
    const data = backup({
      annotations: [note({ id: 'a9', book_id: 'ghost' })],
      collectionBooks: [{ collection_id: 'c1', book_id: 'ghost', added_at: 1 }],
      sessions: [session({ book_id: 'ghost' })],
    })
    const plan = planRestore(data, empty, newId)
    expect(plan.annotations).toEqual([])
    expect(plan.collectionBooks).toEqual([])
    expect(plan.sessions[0].book_id).toBeNull()
  })

  it('adds a book only once when the backup lists the same file twice', () => {
    const data = backup({ books: [book(), book({ id: 'b2' })] })
    const plan = planRestore(data, empty, newId)
    expect(plan.newBooks).toHaveLength(1)
  })
})

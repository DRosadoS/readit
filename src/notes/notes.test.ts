import { describe, expect, it } from 'vitest'
import type { Annotation } from '../db/types'
import { countNotes, filterNotes, groupByBook, isFiltering, NO_FILTER, notesToMarkdown, type NoteBook } from './notes'

const ann = (over: Partial<Annotation>): Annotation => ({
  id: 'a',
  book_id: 'b1',
  kind: 'highlight',
  cfi: 'epubcfi(/6/4!/4/2)',
  color: 'yellow',
  style: 'highlight',
  text: 'Some text',
  note: null,
  chapter: null,
  created_at: 1,
  updated_at: 1,
  ...over,
})

const book = (id: string, title: string, author = ''): NoteBook => ({ id, title, author, hash: id, cover_path: null })

const all = [
  ann({ id: 'h1', text: 'Fear is the mind-killer', note: 'Litany against fear', color: 'pink', chapter: 'Chapter 1' }),
  ann({ id: 'h2', text: 'El camino más corto', color: 'blue' }),
  ann({ id: 'k1', kind: 'bookmark', color: null, style: null, text: 'Opening lines', chapter: 'Prologue' }),
  ann({ id: 'h3', book_id: 'b2', text: 'Another book', color: null }),
]
const ids = (list: Annotation[]) => list.map((a) => a.id)

describe('filterNotes', () => {
  it('keeps everything with no filter', () => {
    expect(ids(filterNotes(all, NO_FILTER))).toEqual(['h1', 'h2', 'k1', 'h3'])
  })

  it('filters by kind', () => {
    expect(ids(filterNotes(all, { ...NO_FILTER, kind: 'highlight' }))).toEqual(['h1', 'h2', 'h3'])
    expect(ids(filterNotes(all, { ...NO_FILTER, kind: 'bookmark' }))).toEqual(['k1'])
    expect(ids(filterNotes(all, { ...NO_FILTER, kind: 'note' }))).toEqual(['h1'])
  })

  it('filters by color, treating a highlight without color as yellow, and leaves bookmarks out', () => {
    expect(ids(filterNotes(all, { ...NO_FILTER, color: 'pink' }))).toEqual(['h1'])
    expect(ids(filterNotes(all, { ...NO_FILTER, color: 'yellow' }))).toEqual(['h3'])
  })

  it('filters by book', () => {
    expect(ids(filterNotes(all, { ...NO_FILTER, bookId: 'b2' }))).toEqual(['h3'])
  })

  it('searches text, notes and chapters ignoring case and accents', () => {
    expect(ids(filterNotes(all, { ...NO_FILTER, query: 'LITANY' }))).toEqual(['h1'])
    expect(ids(filterNotes(all, { ...NO_FILTER, query: 'mas corto' }))).toEqual(['h2'])
    expect(ids(filterNotes(all, { ...NO_FILTER, query: 'prologue' }))).toEqual(['k1'])
    expect(filterNotes(all, { ...NO_FILTER, query: 'nothing like this' })).toEqual([])
  })

  it('combines filters', () => {
    expect(ids(filterNotes(all, { ...NO_FILTER, kind: 'highlight', query: 'fear', color: 'pink', bookId: 'b1' }))).toEqual(['h1'])
    expect(filterNotes(all, { ...NO_FILTER, kind: 'bookmark', color: 'pink' })).toEqual([])
  })

  it('knows when a filter is active', () => {
    expect(isFiltering(NO_FILTER)).toBe(false)
    expect(isFiltering({ ...NO_FILTER, query: '  ' })).toBe(false)
    expect(isFiltering({ ...NO_FILTER, color: 'blue' })).toBe(true)
  })
})

describe('groupByBook', () => {
  const books = [book('b1', 'Dune', 'Frank Herbert'), book('b2', 'Emma')]

  it('puts the most recently annotated book first', () => {
    const groups = groupByBook([ann({ id: 'x', book_id: 'b1', updated_at: 10 }), ann({ id: 'y', book_id: 'b2', updated_at: 20 })], books)
    expect(groups.map((g) => g.book.id)).toEqual(['b2', 'b1'])
  })

  it('counts an edited note as recent activity', () => {
    const groups = groupByBook([ann({ id: 'x', book_id: 'b1', created_at: 1, updated_at: 50 }), ann({ id: 'y', book_id: 'b2', created_at: 20, updated_at: 20 })], books)
    expect(groups.map((g) => g.book.id)).toEqual(['b1', 'b2'])
  })

  it('orders the notes of a book by their position in it', () => {
    const groups = groupByBook(
      [
        ann({ id: 'late', cfi: 'epubcfi(/6/10!/4/2)', created_at: 1 }),
        ann({ id: 'early', cfi: 'epubcfi(/6/2!/4/2)', created_at: 9 }),
        ann({ id: 'middle', cfi: 'epubcfi(/6/6!/4/2)', created_at: 5 }),
      ],
      books,
    )
    expect(groups[0].items.map((a) => a.id)).toEqual(['early', 'middle', 'late'])
  })

  it('ignores notes of books that are no longer in the library', () => {
    expect(groupByBook([ann({ book_id: 'gone' })], books)).toEqual([])
  })
})

describe('countNotes', () => {
  it('counts highlights, those with a note, and bookmarks', () => {
    expect(countNotes(all)).toEqual({ highlights: 3, notes: 1, bookmarks: 1 })
  })
})

describe('notesToMarkdown', () => {
  it('writes every book with its quotes, notes and bookmarks', () => {
    const groups = groupByBook(all, [book('b1', 'Dune', 'Frank Herbert'), book('b2', 'Emma')])
    const md = notesToMarkdown(groups, Date.UTC(2026, 0, 15, 12))
    expect(md).toMatch(/^# .+\n/)
    expect(md).toContain('## Dune\n\n*Frank Herbert*')
    expect(md).toContain('## Emma')
    expect(md).not.toContain('*undefined*')
    expect(md).toContain('### Chapter 1\n\n> Fear is the mind-killer\n\nLitany against fear')
    expect(md).toContain('> El camino más corto')
    expect(md).toContain('- Prologue — “Opening lines…”')
    expect(md.endsWith('\n')).toBe(true)
  })
})

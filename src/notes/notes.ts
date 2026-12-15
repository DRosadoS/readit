import type { Annotation, Book, HighlightColor } from '../db/types'
import { getT } from '../i18n'
import { compareText, foldText, formatDate } from '../lib/format'
import { byPosition } from '../reader/annotationOrder'

/** `note` = highlights that have a written note. */
export type NoteKind = 'all' | 'highlight' | 'note' | 'bookmark'

export interface NoteFilter {
  query: string
  kind: NoteKind
  color: HighlightColor | null
  bookId: string | null
}

export const NO_FILTER: NoteFilter = { query: '', kind: 'all', color: null, bookId: null }

export const isFiltering = (f: NoteFilter) => f.query.trim() !== '' || f.kind !== 'all' || f.color !== null || f.bookId !== null

export function filterNotes(annotations: Annotation[], filter: NoteFilter): Annotation[] {
  const query = foldText(filter.query.trim())
  return annotations.filter((a) => {
    if (filter.bookId && a.book_id !== filter.bookId) return false
    if (filter.kind === 'highlight' && a.kind !== 'highlight') return false
    if (filter.kind === 'bookmark' && a.kind !== 'bookmark') return false
    if (filter.kind === 'note' && !(a.kind === 'highlight' && a.note)) return false
    // A color only makes sense for highlights, so it leaves bookmarks out
    if (filter.color && (a.kind !== 'highlight' || (a.color ?? 'yellow') !== filter.color)) return false
    if (query && !foldText(`${a.text ?? ''} ${a.note ?? ''} ${a.chapter ?? ''}`).includes(query)) return false
    return true
  })
}

export type NoteBook = Pick<Book, 'id' | 'title' | 'author' | 'hash' | 'cover_path'>

export interface NoteGroup {
  book: NoteBook
  /** In book order. */
  items: Annotation[]
}

/**
 * One group per book, the most recently annotated first and each book's notes in reading order.
 * Annotations of books that are not in the library are left out.
 */
export function groupByBook(annotations: Annotation[], books: NoteBook[]): NoteGroup[] {
  const byId = new Map(books.map((b) => [b.id, b]))
  const groups = new Map<string, { group: NoteGroup; latest: number }>()
  for (const a of annotations) {
    const book = byId.get(a.book_id)
    if (!book) continue
    const entry = groups.get(book.id) ?? { group: { book, items: [] }, latest: 0 }
    entry.group.items.push(a)
    entry.latest = Math.max(entry.latest, a.updated_at, a.created_at)
    groups.set(book.id, entry)
  }
  return [...groups.values()]
    .sort((x, y) => y.latest - x.latest || compareText(x.group.book.title, y.group.book.title))
    .map(({ group }) => ({ ...group, items: [...group.items].sort(byPosition) }))
}

export function countNotes(annotations: Annotation[]) {
  let highlights = 0
  let notes = 0
  let bookmarks = 0
  for (const a of annotations) {
    if (a.kind === 'bookmark') bookmarks++
    else {
      highlights++
      if (a.note) notes++
    }
  }
  return { highlights, notes, bookmarks }
}

/** All the notes of several books in one Markdown document. */
export function notesToMarkdown(groups: NoteGroup[], exportedAt = Date.now()): string {
  const t = getT()
  const lines: string[] = [`# ${t.notes.exportTitle}`, '', t.annotations.exportedOn(formatDate(exportedAt))]

  for (const { book, items } of groups) {
    lines.push('', `## ${book.title}`)
    if (book.author) lines.push('', `*${book.author}*`)

    let chapter: string | null | undefined
    for (const a of items.filter((i) => i.kind === 'highlight')) {
      if (a.chapter !== chapter) {
        chapter = a.chapter
        if (chapter) lines.push('', `### ${chapter}`)
      }
      lines.push('', ...(a.text ?? '').split('\n').map((l) => `> ${l}`))
      if (a.note) lines.push('', a.note)
    }

    const bookmarks = items.filter((i) => i.kind === 'bookmark')
    if (bookmarks.length) {
      lines.push('', `### ${t.annotations.bookmarks}`, '')
      for (const b of bookmarks) lines.push(`- ${b.chapter ?? t.common.noChapter}${b.text ? ` — “${b.text}…”` : ''}`)
    }
  }
  return lines.join('\n') + '\n'
}

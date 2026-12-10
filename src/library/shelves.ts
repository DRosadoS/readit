import type { Book, CollectionBook } from '../db/types'
import { collator, foldText } from '../lib/format'
import type { LibrarySort } from '../stores/settings'

export type Shelf = 'all' | 'reading' | 'want' | 'finished' | `c:${string}`

export const SHELF_TITLES: Record<'all' | 'reading' | 'want' | 'finished', string> = {
  all: 'Todos los libros',
  reading: 'Leyendo ahora',
  want: 'Quiero leer',
  finished: 'Terminados',
}

export function parseShelf(value: string | null): Shelf {
  if (value === 'reading' || value === 'want' || value === 'finished') return value
  if (value?.startsWith('c:') && value.length > 2) return value as Shelf
  return 'all'
}

export const collectionIdOf = (shelf: Shelf) => (shelf.startsWith('c:') ? shelf.slice(2) : null)

export function filterBooks(
  books: Book[],
  { shelf, query, membership }: { shelf: Shelf; query: string; membership: CollectionBook[] },
): Book[] {
  let out = books
  const collectionId = collectionIdOf(shelf)
  if (collectionId) {
    const ids = new Set(membership.filter((m) => m.collection_id === collectionId).map((m) => m.book_id))
    out = out.filter((b) => ids.has(b.id))
  } else if (shelf !== 'all') {
    out = out.filter((b) => b.status === shelf)
  }
  const q = foldText(query.trim())
  if (q) out = out.filter((b) => foldText(`${b.title} ${b.author}`).includes(q))
  return out
}

const lastActivity = (b: Book) => b.last_opened_at ?? b.added_at

export function sortBooks(books: Book[], sort: LibrarySort): Book[] {
  const out = [...books]
  switch (sort) {
    case 'title':
      return out.sort((a, b) => collator.compare(a.title, b.title))
    case 'author':
      return out.sort((a, b) => collator.compare(a.author, b.author) || collator.compare(a.title, b.title))
    case 'added':
      return out.sort((a, b) => b.added_at - a.added_at)
    case 'recent':
    default:
      return out.sort((a, b) => lastActivity(b) - lastActivity(a))
  }
}

/** Libros empezados y no terminados, del más reciente al más antiguo. */
export function continueReading(books: Book[], limit = 6): Book[] {
  return books
    .filter((b) => b.status === 'reading' && b.last_opened_at)
    .sort((a, b) => (b.last_opened_at ?? 0) - (a.last_opened_at ?? 0))
    .slice(0, limit)
}

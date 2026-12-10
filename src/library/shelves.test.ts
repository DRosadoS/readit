import { describe, expect, it } from 'vitest'
import type { Book } from '../db/types'
import { continueReading, filterBooks, parseShelf, sortBooks } from './shelves'

const book = (over: Partial<Book>): Book => ({
  id: 'x',
  hash: 'h',
  title: 'T',
  author: '',
  language: null,
  publisher: null,
  description: null,
  format: 'epub',
  file_path: '',
  cover_path: null,
  added_at: 0,
  last_opened_at: null,
  progress: 0,
  location_cfi: null,
  status: 'none',
  finished_at: null,
  ...over,
})

const books = [
  book({ id: 'a', title: 'Cien años de soledad', author: 'Gabriel García Márquez', added_at: 1, status: 'finished' }),
  book({ id: 'b', title: 'Ética', author: 'Spinoza', added_at: 3, last_opened_at: 50, status: 'reading', progress: 0.4 }),
  book({ id: 'c', title: 'Dune', author: 'Frank Herbert', added_at: 2, last_opened_at: 90, status: 'reading', progress: 0.1 }),
]

describe('parseShelf', () => {
  it('valida el parámetro de la URL', () => {
    expect(parseShelf('want')).toBe('want')
    expect(parseShelf('c:123')).toBe('c:123')
    expect(parseShelf('c:')).toBe('all')
    expect(parseShelf('otro')).toBe('all')
    expect(parseShelf(null)).toBe('all')
  })
})

describe('filterBooks', () => {
  it('filtra por estado, colección y texto sin tildes', () => {
    expect(filterBooks(books, { shelf: 'reading', query: '', membership: [] }).map((b) => b.id)).toEqual(['b', 'c'])
    expect(
      filterBooks(books, { shelf: 'c:col', query: '', membership: [{ collection_id: 'col', book_id: 'a', added_at: 0 }] }).map((b) => b.id),
    ).toEqual(['a'])
    expect(filterBooks(books, { shelf: 'all', query: 'garcia marquez', membership: [] }).map((b) => b.id)).toEqual(['a'])
    expect(filterBooks(books, { shelf: 'all', query: 'etica', membership: [] }).map((b) => b.id)).toEqual(['b'])
  })
})

describe('sortBooks', () => {
  it('ordena por título con reglas del español', () => {
    expect(sortBooks(books, 'title').map((b) => b.id)).toEqual(['a', 'c', 'b'])
  })
  it('recientes primero (última apertura o fecha de añadido)', () => {
    expect(sortBooks(books, 'recent').map((b) => b.id)).toEqual(['c', 'b', 'a'])
  })
})

describe('continueReading', () => {
  it('solo libros en lectura, del más reciente al más antiguo', () => {
    expect(continueReading(books).map((b) => b.id)).toEqual(['c', 'b'])
  })
})

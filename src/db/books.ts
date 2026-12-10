import { execute, now, select } from './client'
import type { Book, BookStatus } from './types'

export const listBooks = () => select<Book>('SELECT * FROM books')

export async function findBookByHash(hash: string): Promise<Book | null> {
  const rows = await select<Book>('SELECT * FROM books WHERE hash = $1', [hash])
  return rows[0] ?? null
}

export type NewBook = Pick<
  Book,
  'id' | 'hash' | 'title' | 'author' | 'language' | 'publisher' | 'description' | 'format' | 'file_path' | 'cover_path'
>

export async function insertBook(b: NewBook): Promise<Book> {
  const added_at = now()
  await execute(
    `INSERT INTO books (id, hash, title, author, language, publisher, description, format, file_path, cover_path, added_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [b.id, b.hash, b.title, b.author, b.language, b.publisher, b.description, b.format, b.file_path, b.cover_path, added_at],
  )
  return {
    ...b,
    added_at,
    last_opened_at: null,
    progress: 0,
    location_cfi: null,
    status: 'none',
    finished_at: null,
  }
}

export const updateProgress = (id: string, progress: number, cfi: string) =>
  execute('UPDATE books SET progress = $1, location_cfi = $2, last_opened_at = $3 WHERE id = $4', [progress, cfi, now(), id])

/** Al abrir un libro: actualiza la fecha y lo pasa a "leyendo" si no lo estaba. */
export const markOpened = (id: string, at: number) =>
  execute(
    `UPDATE books SET last_opened_at = $1,
       status = CASE WHEN status IN ('none', 'want') THEN 'reading' ELSE status END
     WHERE id = $2`,
    [at, id],
  )

export const setBookStatus = (id: string, status: BookStatus, finishedAt: number | null) =>
  execute('UPDATE books SET status = $1, finished_at = $2 WHERE id = $3', [status, finishedAt, id])

export const deleteBookRow = (id: string) => execute('DELETE FROM books WHERE id = $1', [id])

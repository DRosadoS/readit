import { execute, now, select, uid } from './client'
import type { Collection, CollectionBook } from './types'

export const listCollections = () => select<Collection>('SELECT * FROM collections ORDER BY sort_order, created_at')

export const listCollectionBooks = () => select<CollectionBook>('SELECT * FROM collection_books')

export async function createCollection(name: string, sortOrder: number): Promise<Collection> {
  const c: Collection = { id: uid(), name, sort_order: sortOrder, created_at: now() }
  await execute('INSERT INTO collections (id, name, sort_order, created_at) VALUES ($1, $2, $3, $4)', [
    c.id,
    c.name,
    c.sort_order,
    c.created_at,
  ])
  return c
}

export const renameCollection = (id: string, name: string) =>
  execute('UPDATE collections SET name = $1 WHERE id = $2', [name, id])

export const deleteCollection = (id: string) => execute('DELETE FROM collections WHERE id = $1', [id])

export async function reorderCollections(ids: string[]) {
  for (const [i, id] of ids.entries()) await execute('UPDATE collections SET sort_order = $1 WHERE id = $2', [i, id])
}

export const addBookToCollection = (collectionId: string, bookId: string) =>
  execute('INSERT OR IGNORE INTO collection_books (collection_id, book_id, added_at) VALUES ($1, $2, $3)', [
    collectionId,
    bookId,
    now(),
  ])

export const removeBookFromCollection = (collectionId: string, bookId: string) =>
  execute('DELETE FROM collection_books WHERE collection_id = $1 AND book_id = $2', [collectionId, bookId])

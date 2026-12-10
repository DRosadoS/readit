import { invoke } from '@tauri-apps/api/core'
import { create } from 'zustand'
import * as booksDb from '../db/books'
import * as collectionsDb from '../db/collections'
import { now } from '../db/client'
import type { Book, BookStatus, Collection, CollectionBook } from '../db/types'

interface LibraryState {
  books: Book[]
  collections: Collection[]
  membership: CollectionBook[]
  loaded: boolean
  load(): Promise<void>
  addBook(book: Book): void
  patchBook(id: string, patch: Partial<Book>): void
  removeBook(id: string): Promise<void>
  setStatus(id: string, status: BookStatus): Promise<void>
  createCollection(name: string): Promise<Collection>
  renameCollection(id: string, name: string): Promise<void>
  deleteCollection(id: string): Promise<void>
  addToCollection(collectionId: string, bookId: string): Promise<void>
  removeFromCollection(collectionId: string, bookId: string): Promise<void>
  reorderCollections(ids: string[]): Promise<void>
}

export const useLibrary = create<LibraryState>((set, get) => ({
  books: [],
  collections: [],
  membership: [],
  loaded: false,

  async load() {
    const [books, collections, membership] = await Promise.all([
      booksDb.listBooks(),
      collectionsDb.listCollections(),
      collectionsDb.listCollectionBooks(),
    ])
    set({ books, collections, membership, loaded: true })
  },

  addBook: (book) => set((s) => ({ books: [...s.books, book] })),

  patchBook: (id, patch) => set((s) => ({ books: s.books.map((b) => (b.id === id ? { ...b, ...patch } : b)) })),

  async removeBook(id) {
    const book = get().books.find((b) => b.id === id)
    if (!book) return
    await booksDb.deleteBookRow(id)
    set((s) => ({
      books: s.books.filter((b) => b.id !== id),
      membership: s.membership.filter((m) => m.book_id !== id),
    }))
    const paths = [book.file_path, book.cover_path].filter((p): p is string => !!p)
    await invoke('delete_book_files', { paths }).catch((e) => console.error('No se pudieron borrar los archivos', e))
  },

  async setStatus(id, status) {
    const finishedAt = status === 'finished' ? now() : null
    await booksDb.setBookStatus(id, status, finishedAt)
    get().patchBook(id, { status, finished_at: finishedAt })
  },

  async createCollection(name) {
    const c = await collectionsDb.createCollection(name, get().collections.length)
    set((s) => ({ collections: [...s.collections, c] }))
    return c
  },

  async renameCollection(id, name) {
    await collectionsDb.renameCollection(id, name)
    set((s) => ({ collections: s.collections.map((c) => (c.id === id ? { ...c, name } : c)) }))
  },

  async deleteCollection(id) {
    await collectionsDb.deleteCollection(id)
    set((s) => ({
      collections: s.collections.filter((c) => c.id !== id),
      membership: s.membership.filter((m) => m.collection_id !== id),
    }))
  },

  async addToCollection(collectionId, bookId) {
    if (get().membership.some((m) => m.collection_id === collectionId && m.book_id === bookId)) return
    await collectionsDb.addBookToCollection(collectionId, bookId)
    set((s) => ({ membership: [...s.membership, { collection_id: collectionId, book_id: bookId, added_at: now() }] }))
  },

  async removeFromCollection(collectionId, bookId) {
    await collectionsDb.removeBookFromCollection(collectionId, bookId)
    set((s) => ({
      membership: s.membership.filter((m) => !(m.collection_id === collectionId && m.book_id === bookId)),
    }))
  },

  async reorderCollections(ids) {
    const byId = new Map(get().collections.map((c) => [c.id, c]))
    set({ collections: ids.flatMap((id, i) => (byId.has(id) ? [{ ...byId.get(id)!, sort_order: i }] : [])) })
    await collectionsDb.reorderCollections(ids)
  },
}))

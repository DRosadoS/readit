import { BookOpen, Bookmark, BookmarkX, CircleCheck, CircleDashed, FolderMinus, FolderPlus, Info, Plus, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router'
import { confirmDialog, promptDialog } from '../app/dialogs'
import type { MenuEntry } from '../app/MenuEntries'
import type { Book } from '../db/types'
import { getT, useT } from '../i18n'
import { useLibrary } from '../stores/library'
import { toast } from '../stores/toasts'
import { useUi } from '../stores/ui'
import { collectionIdOf, type Shelf } from './shelves'

export async function createCollectionInteractive(): Promise<string | null> {
  const t = getT()
  const name = await promptDialog({
    title: t.bookMenu.newCollectionTitle,
    placeholder: t.bookMenu.newCollectionPlaceholder,
    confirmLabel: t.common.create,
  })
  if (!name?.trim()) return null
  const c = await useLibrary.getState().createCollection(name.trim())
  return c.id
}

export function useBookMenu(book: Book, shelf: Shelf): MenuEntry[] {
  const navigate = useNavigate()
  const t = useT()
  const { collections, membership, setStatus, addToCollection, removeFromCollection, removeBook } = useLibrary()
  const inCollection = new Set(membership.filter((m) => m.book_id === book.id).map((m) => m.collection_id))
  const currentCollection = collectionIdOf(shelf)
  const currentCollectionName = collections.find((c) => c.id === currentCollection)?.name

  const add = async (collectionId: string) => {
    await addToCollection(collectionId, book.id)
    const name = useLibrary.getState().collections.find((c) => c.id === collectionId)?.name
    toast(getT().bookMenu.addedTo(name ?? ''), 'success')
  }

  const entries: MenuEntry[] = [
    { type: 'item', label: t.bookMenu.open, icon: BookOpen, onSelect: () => navigate(`/read/${book.id}`) },
    { type: 'separator' },
    book.status === 'finished'
      ? {
          type: 'item',
          label: t.bookMenu.markUnfinished,
          icon: CircleDashed,
          onSelect: () => void setStatus(book.id, book.progress > 0 ? 'reading' : 'none'),
        }
      : { type: 'item', label: t.bookMenu.markFinished, icon: CircleCheck, onSelect: () => void setStatus(book.id, 'finished') },
    book.status === 'want'
      ? { type: 'item', label: t.bookMenu.removeWant, icon: BookmarkX, onSelect: () => void setStatus(book.id, 'none') }
      : { type: 'item', label: t.bookMenu.addWant, icon: Bookmark, onSelect: () => void setStatus(book.id, 'want') },
    {
      type: 'sub',
      label: t.bookMenu.addToCollection,
      icon: FolderPlus,
      entries: [
        ...collections
          .filter((c) => !inCollection.has(c.id))
          .map((c): MenuEntry => ({ type: 'item', label: c.name, onSelect: () => void add(c.id) })),
        ...(collections.length > inCollection.size ? [{ type: 'separator' } as const] : []),
        {
          type: 'item',
          label: t.bookMenu.newCollection,
          icon: Plus,
          onSelect: async () => {
            const id = await createCollectionInteractive()
            if (id) await add(id)
          },
        },
      ],
    },
  ]

  if (currentCollection && currentCollectionName) {
    entries.push({
      type: 'item',
      label: t.bookMenu.removeFrom(currentCollectionName),
      icon: FolderMinus,
      onSelect: () => void removeFromCollection(currentCollection, book.id),
    })
  }

  entries.push(
    { type: 'separator' },
    { type: 'item', label: t.bookMenu.info, icon: Info, onSelect: () => useUi.setState({ infoBookId: book.id }) },
    {
      type: 'item',
      label: t.bookMenu.deleteBook,
      icon: Trash2,
      danger: true,
      onSelect: async () => {
        const ok = await confirmDialog({
          title: t.bookMenu.deleteTitle(book.title),
          message: t.bookMenu.deleteMessage,
          confirmLabel: t.common.delete,
          danger: true,
        })
        if (ok) await removeBook(book.id)
      },
    },
  )
  return entries
}

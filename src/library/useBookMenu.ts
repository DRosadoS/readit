import { BookOpen, Bookmark, BookmarkX, CircleCheck, CircleDashed, FolderMinus, FolderPlus, Info, Plus, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router'
import { confirmDialog, promptDialog } from '../app/dialogs'
import type { MenuEntry } from '../app/MenuEntries'
import type { Book } from '../db/types'
import { useLibrary } from '../stores/library'
import { toast } from '../stores/toasts'
import { useUi } from '../stores/ui'
import { collectionIdOf, type Shelf } from './shelves'

export async function createCollectionInteractive(): Promise<string | null> {
  const name = await promptDialog({
    title: 'Nueva colección',
    placeholder: 'Por ejemplo: Ciencia ficción',
    confirmLabel: 'Crear',
  })
  if (!name?.trim()) return null
  const c = await useLibrary.getState().createCollection(name.trim())
  return c.id
}

export function useBookMenu(book: Book, shelf: Shelf): MenuEntry[] {
  const navigate = useNavigate()
  const { collections, membership, setStatus, addToCollection, removeFromCollection, removeBook } = useLibrary()
  const inCollection = new Set(membership.filter((m) => m.book_id === book.id).map((m) => m.collection_id))
  const currentCollection = collectionIdOf(shelf)
  const currentCollectionName = collections.find((c) => c.id === currentCollection)?.name

  const add = async (collectionId: string) => {
    await addToCollection(collectionId, book.id)
    const name = useLibrary.getState().collections.find((c) => c.id === collectionId)?.name
    toast(`Añadido a «${name}»`, 'success')
  }

  const entries: MenuEntry[] = [
    { type: 'item', label: 'Abrir', icon: BookOpen, onSelect: () => navigate(`/read/${book.id}`) },
    { type: 'separator' },
    book.status === 'finished'
      ? {
          type: 'item',
          label: 'Marcar como no terminado',
          icon: CircleDashed,
          onSelect: () => void setStatus(book.id, book.progress > 0 ? 'reading' : 'none'),
        }
      : { type: 'item', label: 'Marcar como terminado', icon: CircleCheck, onSelect: () => void setStatus(book.id, 'finished') },
    book.status === 'want'
      ? { type: 'item', label: 'Quitar de Quiero leer', icon: BookmarkX, onSelect: () => void setStatus(book.id, 'none') }
      : { type: 'item', label: 'Añadir a Quiero leer', icon: Bookmark, onSelect: () => void setStatus(book.id, 'want') },
    {
      type: 'sub',
      label: 'Añadir a colección',
      icon: FolderPlus,
      entries: [
        ...collections
          .filter((c) => !inCollection.has(c.id))
          .map((c): MenuEntry => ({ type: 'item', label: c.name, onSelect: () => void add(c.id) })),
        ...(collections.length > inCollection.size ? [{ type: 'separator' } as const] : []),
        {
          type: 'item',
          label: 'Nueva colección…',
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
      label: `Quitar de «${currentCollectionName}»`,
      icon: FolderMinus,
      onSelect: () => void removeFromCollection(currentCollection, book.id),
    })
  }

  entries.push(
    { type: 'separator' },
    { type: 'item', label: 'Información', icon: Info, onSelect: () => useUi.setState({ infoBookId: book.id }) },
    {
      type: 'item',
      label: 'Eliminar de la biblioteca…',
      icon: Trash2,
      danger: true,
      onSelect: async () => {
        const ok = await confirmDialog({
          title: `¿Eliminar «${book.title}»?`,
          message: 'Se borrarán el libro, sus subrayados, notas y marcadores. Esta acción no se puede deshacer.',
          confirmLabel: 'Eliminar',
          danger: true,
        })
        if (ok) await removeBook(book.id)
      },
    },
  )
  return entries
}

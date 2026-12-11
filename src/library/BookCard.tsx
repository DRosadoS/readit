import { MoreHorizontal } from 'lucide-react'
import { ContextMenu, DropdownMenu } from 'radix-ui'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { MenuEntries } from '../app/MenuEntries'
import type { Book } from '../db/types'
import { useT } from '../i18n'
import { formatPercent } from '../lib/format'
import { BookCover } from './BookCover'
import type { Shelf } from './shelves'
import { useBookMenu } from './useBookMenu'

export const BOOK_DRAG_TYPE = 'application/x-readit-book'

const contextParts = ContextMenu as unknown as typeof DropdownMenu

/** Contenido del menú: solo se monta cuando el menú está abierto. */
function BookMenuContent({ book, shelf, kind }: { book: Book; shelf: Shelf; kind: 'context' | 'dropdown' }) {
  const entries = useBookMenu(book, shelf)
  return <MenuEntries entries={entries} parts={kind === 'context' ? contextParts : DropdownMenu} />
}

export function BookContextMenu({ book, shelf, children }: { book: Book; shelf: Shelf; children: ReactNode }) {
  return (
    <ContextMenu.Root modal={false}>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="menu" collisionPadding={8}>
          <BookMenuContent book={book} shelf={shelf} kind="context" />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}

export function BookDropdownMenu({ book, shelf, className = '' }: { book: Book; shelf: Shelf; className?: string }) {
  const t = useT()
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button className={`icon-btn size-7 ${className}`} aria-label={t.common.moreOptions} onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal size={16} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="end" collisionPadding={8}>
          <BookMenuContent book={book} shelf={shelf} kind="dropdown" />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export function StatusLabel({ book }: { book: Book }) {
  const t = useT()
  if (book.status === 'finished') return <span className="text-[11px] font-semibold tracking-wide text-muted uppercase">{t.library.statusFinished}</span>
  if (book.progress > 0 && book.status !== 'want')
    return <span className="text-[12px] text-muted tabular-nums">{formatPercent(book.progress)}</span>
  if (!book.last_opened_at) return <span className="text-[11px] font-semibold tracking-wide text-accent-text uppercase">{t.library.statusNew}</span>
  return <span className="text-[12px] text-muted">{book.status === 'want' ? t.library.statusWant : ''}</span>
}

export const startBookDrag = (e: React.DragEvent, book: Book) => {
  e.dataTransfer.setData(BOOK_DRAG_TYPE, book.id)
  e.dataTransfer.effectAllowed = 'copy'
}

export function BookCard({ book, shelf }: { book: Book; shelf: Shelf }) {
  const navigate = useNavigate()
  const open = () => navigate(`/read/${book.id}`)
  const t = useT()

  return (
    <BookContextMenu book={book} shelf={shelf}>
      <div className="group flex min-w-0 flex-col" draggable onDragStart={(e) => startBookDrag(e, book)}>
        <button
          className="relative aspect-[2/3] w-full rounded transition-transform duration-150 group-hover:-translate-y-0.5"
          onClick={open}
          title={`${book.title}${book.author ? ` — ${book.author}` : ''}`}
        >
          <span className="absolute inset-0 flex items-end justify-center">
            <BookCover book={book} />
          </span>
        </button>
        <div className="mt-2 flex h-7 items-center justify-between">
          <StatusLabel book={book} />
          <BookDropdownMenu book={book} shelf={shelf} className="opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100" />
        </div>
        <div className="truncate text-[13px] leading-tight font-medium">{book.title}</div>
        <div className="truncate text-[12px] text-muted">{book.author || t.common.unknownAuthor}</div>
      </div>
    </BookContextMenu>
  )
}

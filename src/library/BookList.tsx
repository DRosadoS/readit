import { useNavigate } from 'react-router'
import type { Book } from '../db/types'
import { useT } from '../i18n'
import { formatDate } from '../lib/format'
import { BookContextMenu, BookDropdownMenu, startBookDrag, StatusLabel } from './BookCard'
import { BookCover } from './BookCover'
import type { Shelf } from './shelves'

export function BookList({ books, shelf }: { books: Book[]; shelf: Shelf }) {
  const navigate = useNavigate()
  const t = useT()
  return (
    <div className="px-8 pb-10">
      <div className="grid grid-cols-[56px_minmax(0,3fr)_minmax(0,2fr)_110px_110px_36px] items-center gap-4 border-b border-line px-2 pb-2 text-[11px] font-semibold tracking-wide text-subtle uppercase">
        <span />
        <span>{t.library.columns.title}</span>
        <span>{t.library.columns.author}</span>
        <span>{t.library.columns.progress}</span>
        <span>{t.library.columns.added}</span>
        <span />
      </div>
      {books.map((book) => (
        <BookContextMenu key={book.id} book={book} shelf={shelf}>
          <div
            className="group grid cursor-default grid-cols-[56px_minmax(0,3fr)_minmax(0,2fr)_110px_110px_36px] items-center gap-4 rounded-md px-2 py-2 hover:bg-hover"
            draggable
            onDragStart={(e) => startBookDrag(e, book)}
            onDoubleClick={() => navigate(`/read/${book.id}`)}
          >
            <button className="flex h-[72px] w-12 items-end justify-center" onClick={() => navigate(`/read/${book.id}`)}>
              <BookCover book={book} />
            </button>
            <div className="truncate text-[13px] font-medium">{book.title}</div>
            <div className="truncate text-[13px] text-muted">{book.author || t.common.unknownAuthor}</div>
            <StatusLabel book={book} />
            <span className="text-[12px] text-muted">{formatDate(book.added_at)}</span>
            <BookDropdownMenu book={book} shelf={shelf} className="opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100" />
          </div>
        </BookContextMenu>
      ))}
    </div>
  )
}

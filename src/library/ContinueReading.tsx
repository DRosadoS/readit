import { useNavigate } from 'react-router'
import type { Book } from '../db/types'
import { useT } from '../i18n'
import { formatPercent } from '../lib/format'
import { BookContextMenu, startBookDrag } from './BookCard'
import { BookCover } from './BookCover'

/** Fila "Seguir leyendo" con los libros empezados más recientes. */
export function ContinueReading({ books }: { books: Book[] }) {
  const navigate = useNavigate()
  const t = useT()
  if (!books.length) return null
  return (
    <section className="mb-8 px-8">
      <h2 className="mb-4 font-display text-[18px] font-semibold">{t.library.continueReading}</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4">
        {books.map((book) => (
          <BookContextMenu key={book.id} book={book} shelf="all">
            <button
              className="group flex items-end gap-4 rounded-xl border border-line bg-elevated/60 p-4 text-left transition-colors hover:bg-elevated"
              draggable
              onDragStart={(e) => startBookDrag(e, book)}
              onClick={() => navigate(`/read/${book.id}`)}
            >
              <div className="flex h-[120px] w-20 shrink-0 items-end justify-center">
                <BookCover book={book} />
              </div>
              <div className="min-w-0 flex-1 pb-1">
                <div className="line-clamp-2 text-[14px] leading-snug font-semibold">{book.title}</div>
                <div className="mt-0.5 truncate text-[12px] text-muted">{book.author || t.common.unknownAuthor}</div>
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-line-strong">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${Math.round(book.progress * 100)}%`, backgroundImage: 'var(--gradient-primary)' }}
                    />
                  </div>
                  <span className="text-[11px] text-muted tabular-nums">{formatPercent(book.progress)}</span>
                </div>
              </div>
            </button>
          </BookContextMenu>
        ))}
      </div>
    </section>
  )
}

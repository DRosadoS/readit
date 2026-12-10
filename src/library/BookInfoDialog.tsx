import { X } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { secondsForBook } from '../db/sessions'
import { formatDate, formatMinutes, formatPercent } from '../lib/format'
import { useLibrary } from '../stores/library'
import { useUi } from '../stores/ui'
import { BookCover } from './BookCover'

const STATUS_LABEL = { none: 'Sin empezar', want: 'Quiero leer', reading: 'Leyendo', finished: 'Terminado' }

const languageName = (code: string | null) => {
  if (!code) return null
  try {
    return new Intl.DisplayNames(['es'], { type: 'language' }).of(code) ?? code
  } catch {
    return code
  }
}

export function BookInfoDialog() {
  const navigate = useNavigate()
  const id = useUi((s) => s.infoBookId)
  const book = useLibrary((s) => s.books.find((b) => b.id === id))
  const [seconds, setSeconds] = useState<number | null>(null)

  useEffect(() => {
    setSeconds(null)
    if (id) void secondsForBook(id).then(setSeconds)
  }, [id])

  const close = () => useUi.setState({ infoBookId: null })

  const rows: [string, string | null][] = book
    ? [
        ['Editorial', book.publisher],
        ['Idioma', languageName(book.language)],
        ['Formato', book.format.toUpperCase()],
        ['Estado', STATUS_LABEL[book.status]],
        ['Progreso', formatPercent(book.progress)],
        ['Tiempo de lectura', seconds ? formatMinutes(Math.floor(seconds / 60)) : seconds === 0 ? '—' : null],
        ['Añadido', formatDate(book.added_at)],
        ['Última lectura', book.last_opened_at ? formatDate(book.last_opened_at) : null],
        ['Terminado', book.finished_at ? formatDate(book.finished_at) : null],
      ]
    : []

  return (
    <Dialog.Root open={!!book} onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog w-[min(92vw,640px)] p-0" aria-describedby={undefined}>
          {book && (
            <div className="flex max-h-[80vh] gap-6 p-6">
              <div className="flex h-[240px] w-40 shrink-0 items-start justify-center">
                <BookCover book={book} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <Dialog.Title className="pr-8 font-serif text-[22px] leading-tight font-semibold">{book.title}</Dialog.Title>
                <p className="mt-1 text-[14px] text-muted">{book.author || 'Autor desconocido'}</p>
                <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
                  {rows
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-muted">{k}</dt>
                        <dd className="truncate">{v}</dd>
                      </div>
                    ))}
                </dl>
                {book.description && (
                  <p className="mt-4 min-h-0 flex-1 overflow-auto pr-2 text-[13px] leading-relaxed whitespace-pre-line text-muted select-text">
                    {book.description}
                  </p>
                )}
                <div className="mt-5 flex justify-end">
                  <button
                    className="btn-accent"
                    onClick={() => {
                      close()
                      navigate(`/read/${book.id}`)
                    }}
                  >
                    {book.progress > 0 ? 'Seguir leyendo' : 'Empezar a leer'}
                  </button>
                </div>
              </div>
              <Dialog.Close className="icon-btn absolute top-3 right-3" aria-label="Cerrar">
                <X size={16} />
              </Dialog.Close>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

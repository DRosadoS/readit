import { ArrowDownUp, BookPlus, Check, LayoutGrid, List } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { useLibrary } from '../stores/library'
import { useSettings, type LibrarySort } from '../stores/settings'
import { useUi } from '../stores/ui'
import { BookCard } from './BookCard'
import { BookList } from './BookList'
import { ContinueReading } from './ContinueReading'
import { pickAndImport } from './importBooks'
import { collectionIdOf, continueReading, filterBooks, parseShelf, SHELF_TITLES, sortBooks, type Shelf } from './shelves'

const SORT_LABELS: Record<LibrarySort, string> = {
  recent: 'Recientes',
  title: 'Título',
  author: 'Autor',
  added: 'Fecha de añadido',
}

const EMPTY: Record<string, { title: string; text: string }> = {
  all: {
    title: 'Tu biblioteca está vacía',
    text: 'Arrastra aquí tus libros EPUB o pulsa «Añadir libros». ReadIt guarda una copia, así que puedes borrar el original.',
  },
  reading: { title: 'No estás leyendo nada', text: 'Los libros que abras aparecerán aquí hasta que los termines.' },
  want: { title: 'Nada en «Quiero leer»', text: 'Usa el menú de un libro para guardarlo para más adelante.' },
  finished: { title: 'Aún no has terminado ningún libro', text: 'Cuando llegues al final de un libro podrás marcarlo como terminado.' },
  collection: { title: 'Colección vacía', text: 'Arrastra libros hasta esta colección en la barra lateral, o usa «Añadir a colección».' },
  search: { title: 'Sin resultados', text: 'Ningún libro coincide con tu búsqueda.' },
}

function Toolbar() {
  const { librarySort, libraryView, set } = useSettings()
  return (
    <div className="flex items-center gap-1.5">
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild>
          <button className="btn border-transparent bg-transparent text-muted hover:text-fg">
            <ArrowDownUp size={14} /> {SORT_LABELS[librarySort]}
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className="menu" align="end">
            <DropdownMenu.Label className="menu-label">Ordenar por</DropdownMenu.Label>
            {(Object.keys(SORT_LABELS) as LibrarySort[]).map((s) => (
              <DropdownMenu.Item key={s} className="menu-item" onSelect={() => set('librarySort', s)}>
                <Check size={15} className={s === librarySort ? 'text-accent-text' : 'invisible'} />
                {SORT_LABELS[s]}
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <div className="segmented w-[72px]">
        <button data-active={libraryView === 'grid'} aria-label="Cuadrícula" onClick={() => set('libraryView', 'grid')}>
          <LayoutGrid size={14} />
        </button>
        <button data-active={libraryView === 'list'} aria-label="Lista" onClick={() => set('libraryView', 'list')}>
          <List size={14} />
        </button>
      </div>
      <button className="btn-accent ml-2" onClick={() => void pickAndImport()}>
        <BookPlus size={15} /> Añadir libros
      </button>
    </div>
  )
}

export function LibraryView() {
  const [params] = useSearchParams()
  const shelf: Shelf = parseShelf(params.get('shelf'))
  const { books, collections, membership } = useLibrary()
  const { librarySort, libraryView } = useSettings()
  const query = useUi((s) => s.librarySearch)

  const collectionId = collectionIdOf(shelf)
  const collection = collections.find((c) => c.id === collectionId)
  const title = collectionId ? (collection?.name ?? 'Colección') : SHELF_TITLES[shelf as keyof typeof SHELF_TITLES]

  const visible = useMemo(
    () => sortBooks(filterBooks(books, { shelf, query, membership }), librarySort),
    [books, shelf, query, membership, librarySort],
  )
  const recent = useMemo(() => (shelf === 'all' && !query ? continueReading(books) : []), [books, shelf, query])

  const empty = query ? EMPTY.search : collectionId ? EMPTY.collection : EMPTY[shelf]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-end justify-between gap-4 px-8 pt-7 pb-6">
        <div className="min-w-0">
          <h1 className="truncate font-display text-[28px] leading-tight font-semibold">{title}</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {visible.length === 1 ? '1 libro' : `${visible.length} libros`}
            {query && ` · búsqueda «${query}»`}
          </p>
        </div>
        <Toolbar />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <ContinueReading books={recent} />
        {visible.length === 0 ? (
          <div className="mx-auto mt-16 flex max-w-sm flex-col items-center px-6 text-center">
            <img src="/logo.png" alt="" className="mb-5 size-16 opacity-90" />
            <h2 className="font-display text-[18px] font-semibold">{empty.title}</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{empty.text}</p>
            {shelf === 'all' && !query && (
              <button className="btn-accent mt-5" onClick={() => void pickAndImport()}>
                <BookPlus size={15} /> Añadir libros
              </button>
            )}
          </div>
        ) : libraryView === 'grid' ? (
          <>
            {recent.length > 0 && <h2 className="mb-4 px-8 font-display text-[18px] font-semibold">Biblioteca</h2>}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-x-7 gap-y-8 px-8 pb-10">
              {visible.map((book) => (
                <BookCard key={book.id} book={book} shelf={shelf} />
              ))}
            </div>
          </>
        ) : (
          <BookList books={visible} shelf={shelf} />
        )}
      </div>
    </div>
  )
}

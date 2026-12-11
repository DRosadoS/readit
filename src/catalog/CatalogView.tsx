import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Folder,
  Globe,
  Languages,
  LoaderCircle,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { confirmDialog, promptDialog } from '../app/dialogs'
import { uid } from '../db/client'
import { getT, languageName, useLocale, useT } from '../i18n'
import { errorMessage } from '../lib/format'
import { coverGradient } from '../library/coverGen'
import { useLibrary } from '../stores/library'
import { useSettings } from '../stores/settings'
import { toast } from '../stores/toasts'
import { catalogImage } from './net'
import { probeOpds } from './sources'
import {
  allSources,
  back,
  downloadBook,
  libraryIdOf,
  loadHome,
  loadMore,
  openFolder,
  reload,
  search,
  selectSource,
  sourceById,
  useCatalog,
} from './store'
import { LANGUAGES, type CatalogBook } from './types'

function CatalogCover({ book }: { book: CatalogBook }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setSrc(null)
    if (book.coverUrl) void catalogImage(book.coverUrl).then((url) => alive && setSrc(url))
    return () => {
      alive = false
    }
  }, [book.coverUrl])

  if (src) {
    return (
      <img
        src={src}
        alt=""
        draggable={false}
        onError={() => setSrc(null)}
        className="block max-h-full max-w-full rounded-[3px] object-contain shadow-cover"
      />
    )
  }
  return (
    <div
      className="@container flex aspect-[2/3] h-full max-w-full flex-col justify-between overflow-hidden rounded-[3px] p-[9%] text-white shadow-cover"
      style={{ background: coverGradient(book.key) }}
    >
      <div className="line-clamp-5 font-serif text-[11cqw] leading-[1.15] font-semibold [text-wrap:balance]">{book.title}</div>
      <div className="line-clamp-2 text-[7.5cqw] leading-snug opacity-80">{book.author}</div>
    </div>
  )
}

function DownloadButton({ book, sourceId }: { book: CatalogBook; sourceId: string }) {
  const navigate = useNavigate()
  const state = useCatalog((s) => s.downloads[book.key])
  const links = useSettings((s) => s.catalogLinks)
  const books = useLibrary((s) => s.books)
  const bookId = libraryIdOf(book.key, links, books)
  const t = useT()

  if (bookId) {
    return (
      <button className="btn w-full text-accent-text" onClick={() => navigate(`/read/${bookId}`)}>
        <BookOpen size={14} /> {t.catalog.read}
      </button>
    )
  }
  if (state?.status === 'preparing' || state?.status === 'downloading') {
    const progress = state.status === 'downloading' ? state.progress : null
    const label =
      progress !== null
        ? t.catalog.downloadingPercent(Math.round(progress * 100))
        : book.download?.slow && state.status === 'downloading'
          ? t.catalog.generating
          : t.catalog.preparing
    return (
      <div className="flex h-8 flex-col justify-center gap-1" role="status">
        <div className="h-1.5 overflow-hidden rounded-full bg-hover">
          <div
            className={`h-full rounded-full bg-accent ${progress === null ? 'w-1/3 animate-[indeterminate_1.2s_ease-in-out_infinite]' : 'transition-[width]'}`}
            style={{ backgroundImage: 'var(--gradient-primary)', ...(progress !== null ? { width: `${Math.max(4, progress * 100)}%` } : {}) }}
          />
        </div>
        <span className="truncate text-[11px] text-subtle">{label}</span>
      </div>
    )
  }
  return (
    <button
      className="btn w-full"
      title={state?.status === 'error' ? state.message : book.download ? t.catalog.downloadFormat(book.download.format) : t.catalog.download}
      onClick={() => void downloadBook(sourceId, book)}
    >
      {state?.status === 'error' ? <RotateCcw size={14} /> : <Download size={14} />}
      {state?.status === 'error' ? t.common.retry : t.catalog.download}
    </button>
  )
}

function CatalogCard({ book, sourceId }: { book: CatalogBook; sourceId: string }) {
  const error = useCatalog((s) => (s.downloads[book.key]?.status === 'error' ? s.downloads[book.key] : null))
  const t = useT()
  return (
    <div className="flex min-w-0 flex-col" title={book.summary}>
      <div className="relative aspect-[2/3] w-full">
        <div className="absolute inset-0 flex items-end justify-center">
          <CatalogCover book={book} />
        </div>
      </div>
      <div className="mt-2.5 min-w-0">
        <p className="line-clamp-2 text-[13px] leading-snug font-medium text-fg">{book.title}</p>
        <p className="mt-0.5 truncate text-[12px] text-muted">{book.author || t.common.unknownAuthor}</p>
      </div>
      <div className="mt-auto pt-2">
        <DownloadButton book={book} sourceId={sourceId} />
      </div>
      {error?.status === 'error' && <p className="mt-1 line-clamp-2 text-[11px] text-danger">{error.message}</p>}
    </div>
  )
}

function LanguageMenu() {
  const language = useSettings((s) => s.catalogLanguage)
  const t = useT()
  const locale = useLocale()
  const nameOf = (code: string) => (code ? languageName(code, locale) : t.catalog.allLanguages)
  const label = nameOf(LANGUAGES.includes(language) ? language : '')
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button className="btn shrink-0">
          <Languages size={14} className="text-muted" /> {label}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="end" sideOffset={4}>
          <DropdownMenu.Label className="menu-label">{t.catalog.booksLanguage}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            value={language}
            onValueChange={(v) => {
              useSettings.getState().set('catalogLanguage', v)
              void reload()
            }}
          >
            {LANGUAGES.map((code) => (
              <DropdownMenu.RadioItem key={code} value={code} className="menu-item">
                <span className="flex-1">{nameOf(code)}</span>
                <DropdownMenu.ItemIndicator className="text-accent-text">✓</DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

async function addOpdsCatalog() {
  const t = getT()
  const url = await promptDialog({
    title: t.catalog.addOpdsTitle,
    label: t.catalog.addOpdsLabel,
    placeholder: 'https://…/opds',
    confirmLabel: t.common.add,
  })
  const trimmed = url?.trim()
  if (!trimmed) return
  try {
    const href = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`).href
    const existing = useSettings.getState().opdsCatalogs.find((c) => c.url === href)
    if (existing) {
      toast(t.catalog.alreadyAdded(existing.name))
      void selectSource(`opds-${existing.id}`)
      return
    }
    const name = await probeOpds(href)
    const catalog = { id: uid(), name: name.slice(0, 40), url: href }
    const { opdsCatalogs, set } = useSettings.getState()
    set('opdsCatalogs', [...opdsCatalogs, catalog])
    toast(t.catalog.added(catalog.name), 'success')
    void selectSource(`opds-${catalog.id}`)
  } catch (e) {
    toast(t.catalog.addFailed(errorMessage(e)), 'error', 8000)
  }
}

async function removeOpdsCatalog(sourceId: string) {
  const { opdsCatalogs, set } = useSettings.getState()
  const catalog = opdsCatalogs.find((c) => `opds-${c.id}` === sourceId)
  if (!catalog) return
  const t = getT()
  const ok = await confirmDialog({
    title: t.catalog.removeTitle(catalog.name),
    message: t.catalog.removeMessage,
    confirmLabel: t.common.remove,
    danger: true,
  })
  if (!ok) return
  set(
    'opdsCatalogs',
    opdsCatalogs.filter((c) => c.id !== catalog.id),
  )
  void selectSource('gutenberg')
}

export function CatalogView() {
  const { sourceId, query, stack, loading, loadingMore, error } = useCatalog()
  useSettings((s) => s.opdsCatalogs) // repinta las pestañas al añadir o quitar catálogos
  const sources = allSources()
  const source = sourceById(sourceId)
  const [text, setText] = useState(query)
  const current = stack.at(-1)
  const isCustom = sourceId.startsWith('opds-')
  const t = useT()

  useEffect(() => {
    if (!useCatalog.getState().stack.length && !useCatalog.getState().loading) void loadHome()
  }, [])
  useEffect(() => setText(query), [query, sourceId])

  const heading = query
    ? t.catalog.resultsFor(query)
    : stack.length > 1
      ? current?.title
      : sourceId === 'gutenberg'
        ? t.catalog.mostDownloaded
        : current?.page.title || source.name

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-8 pt-7 pb-4">
        <h1 className="font-display text-[28px] leading-tight font-semibold">{t.catalog.title}</h1>
        <p className="mt-0.5 text-[13px] text-muted">{t.catalog.subtitle}</p>

        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {sources.map((s) => (
            <button
              key={s.id}
              onClick={() => void selectSource(s.id)}
              className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors ${
                s.id === sourceId ? 'border-accent bg-selected font-medium text-fg' : 'border-line text-muted hover:bg-hover hover:text-fg'
              }`}
            >
              {s.id.startsWith('opds-') && <Globe size={13} />}
              {s.name}
            </button>
          ))}
          <button
            onClick={() => void addOpdsCatalog()}
            className="flex h-8 items-center gap-1.5 rounded-full border border-dashed border-line-strong px-3 text-[13px] text-muted transition-colors hover:bg-hover hover:text-fg"
            title={t.catalog.addCatalogHint}
          >
            <Plus size={13} /> {t.catalog.addCatalog}
          </button>
        </div>

        <form
          className="mt-4 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void search(text)
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-subtle" />
            <input
              className="input h-9 pr-8 pl-8"
              placeholder={t.catalog.searchIn(source.name)}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && text) {
                  setText('')
                  if (query) void loadHome()
                }
              }}
            />
            {text && (
              <button
                type="button"
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-muted hover:bg-hover"
                aria-label={t.common.clearSearch}
                onClick={() => {
                  setText('')
                  if (query) void loadHome()
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>
          {source.languages && <LanguageMenu />}
          <button type="submit" className="btn-accent h-9 shrink-0 px-4">
            {t.catalog.search}
          </button>
        </form>
        <div className="mt-2 flex items-center gap-2 text-[12px] text-subtle">
          <span className="min-w-0 truncate">{source.description}</span>
          {isCustom && (
            <button className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-muted hover:bg-hover hover:text-danger" onClick={() => void removeOpdsCatalog(sourceId)}>
              <Trash2 size={12} /> {t.catalog.removeCatalog}
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-10">
        {!query && source.suggestions && stack.length <= 1 && (
          <div className="mb-6 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[12px] text-subtle">{t.catalog.tryWith}</span>
            {source.suggestions().map((s) => (
              <button
                key={s}
                className="h-7 rounded-full bg-hover px-3 text-[12px] text-fg transition-colors hover:bg-pressed"
                onClick={() => {
                  setText(s)
                  void search(s)
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {stack.length > 1 && (
          <button className="mb-3 -ml-2 flex items-center gap-1 rounded-md px-2 py-1 text-[13px] text-muted hover:bg-hover hover:text-fg" onClick={back}>
            <ChevronLeft size={15} /> {stack.at(-2)?.title}
          </button>
        )}

        {loading ? (
          <div className="mt-20 flex flex-col items-center gap-3 text-[13px] text-muted">
            <LoaderCircle size={22} className="animate-spin text-accent-text" />
            {query ? t.common.searching : t.catalog.loading}
          </div>
        ) : error && !current ? (
          <div className="mx-auto mt-16 flex max-w-sm flex-col items-center text-center">
            <h2 className="font-display text-[17px] font-semibold">{t.catalog.loadFailed}</h2>
            <p className="mt-2 text-[13px] text-muted">{error}</p>
            <button className="btn mt-4" onClick={() => void reload()}>
              <RotateCcw size={14} /> {t.common.retry}
            </button>
          </div>
        ) : !current ? (
          <div className="mx-auto mt-14 flex max-w-sm flex-col items-center text-center">
            <Search size={34} strokeWidth={1.5} className="mb-4 text-accent-text" />
            <h2 className="font-display text-[17px] font-semibold">{t.catalog.emptyTitle}</h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{source.description}</p>
          </div>
        ) : (
          <>
            {heading && <h2 className="mb-4 font-display text-[18px] font-semibold">{heading}</h2>}

            {current.page.folders.length > 0 && (
              <div className="mb-8 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-2">
                {current.page.folders.map((f) => (
                  <button
                    key={f.url}
                    className="flex items-center gap-3 rounded-lg border border-line bg-elevated px-3 py-2.5 text-left transition-colors hover:bg-hover"
                    onClick={() => void openFolder(f)}
                  >
                    <Folder size={16} className="shrink-0 text-accent-text" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium">{f.title}</span>
                      {f.summary && <span className="block truncate text-[11px] text-subtle">{f.summary}</span>}
                    </span>
                    <ChevronRight size={14} className="shrink-0 text-subtle" />
                  </button>
                ))}
              </div>
            )}

            {current.page.books.length === 0 && current.page.folders.length === 0 ? (
              <p className="mt-10 text-center text-[13px] text-muted">
                {t.catalog.noResults(!!source.languages)}
              </p>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-x-7 gap-y-8">
                {current.page.books.map((b) => (
                  <CatalogCard key={b.key} book={b} sourceId={sourceId} />
                ))}
              </div>
            )}

            {current.page.next && (
              <div className="mt-8 flex justify-center">
                <button className="btn" disabled={loadingMore} onClick={() => void loadMore()}>
                  {loadingMore && <LoaderCircle size={14} className="animate-spin" />} {t.catalog.loadMore}
                </button>
              </div>
            )}
            {error && <p className="mt-4 text-center text-[12px] text-danger">{error}</p>}
          </>
        )}

        <p className="mx-auto mt-12 max-w-xl text-center text-[11px] leading-relaxed text-subtle">
          {t.catalog.legal}
        </p>
      </div>
    </div>
  )
}

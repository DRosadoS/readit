import { create } from 'zustand'
import { importFromUrl } from '../library/importBooks'
import { getT } from '../i18n'
import { errorMessage } from '../lib/format'
import { useSettings } from '../stores/settings'
import { BUILTIN_SOURCES, opdsSource } from './sources'
import type { CatalogBook, CatalogFolder, CatalogPage, CatalogSource } from './types'

export type DownloadState =
  | { status: 'preparing' }
  | { status: 'downloading'; progress: number | null }
  | { status: 'error'; message: string }

/** Una pantalla del catálogo: inicio, resultados de búsqueda o una sección OPDS. */
interface Screen {
  title: string
  page: CatalogPage
}

interface CatalogState {
  sourceId: string
  /** Búsqueda enviada ('' = página de inicio de la fuente). */
  query: string
  /** Pila de pantallas (para volver atrás en los catálogos OPDS). */
  stack: Screen[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  downloads: Record<string, DownloadState>
}

export const useCatalog = create<CatalogState>(() => ({
  sourceId: 'gutenberg',
  query: '',
  stack: [],
  loading: false,
  loadingMore: false,
  error: null,
  downloads: {},
}))

export function allSources(): CatalogSource[] {
  return [...BUILTIN_SOURCES, ...useSettings.getState().opdsCatalogs.map(opdsSource)]
}

// Las fuentes OPDS guardan su plantilla de búsqueda: se reutiliza la misma instancia
const cache = new Map<string, CatalogSource>()
export function sourceById(id: string): CatalogSource {
  const fresh = allSources().find((s) => s.id === id) ?? BUILTIN_SOURCES[0]
  const cached = cache.get(fresh.id)
  if (cached && cached.name === fresh.name && cached.description === fresh.description) return cached
  cache.set(fresh.id, fresh)
  return fresh
}

let request = 0

async function load(title: string, task: () => Promise<CatalogPage | null>, push = false) {
  const id = ++request
  useCatalog.setState({ loading: true, error: null, ...(push ? {} : { stack: [] }) })
  try {
    const page = await task()
    if (id !== request) return
    useCatalog.setState((s) => ({
      loading: false,
      stack: page ? (push ? [...s.stack, { title, page }] : [{ title, page }]) : push ? s.stack : [],
    }))
  } catch (e) {
    if (id !== request) return
    useCatalog.setState({ loading: false, error: errorMessage(e) })
  }
}

export function loadHome() {
  const source = sourceById(useCatalog.getState().sourceId)
  useCatalog.setState({ query: '' })
  return load(source.name, () => source.home(useSettings.getState().catalogLanguage))
}

export function selectSource(id: string) {
  if (useCatalog.getState().sourceId === id && useCatalog.getState().stack.length) return
  useCatalog.setState({ sourceId: id, stack: [], error: null })
  return loadHome()
}

export function search(query: string) {
  const q = query.trim()
  if (!q) return loadHome()
  const source = sourceById(useCatalog.getState().sourceId)
  useCatalog.setState({ query: q })
  return load(`“${q}”`, () => source.search(q, useSettings.getState().catalogLanguage))
}

/** Vuelve a cargar lo que se está viendo (tras cambiar el idioma o un error). */
export function reload() {
  const { query } = useCatalog.getState()
  return query ? search(query) : loadHome()
}

export function openFolder(folder: CatalogFolder) {
  const source = sourceById(useCatalog.getState().sourceId)
  if (!source.open) return
  return load(folder.title, () => source.open!(folder.url), true)
}

export function back() {
  request++
  useCatalog.setState((s) => ({ stack: s.stack.slice(0, -1), loading: false, error: null }))
}

export async function loadMore() {
  const { stack, loadingMore, sourceId } = useCatalog.getState()
  const current = stack.at(-1)
  if (!current?.page.next || loadingMore) return
  const id = request
  useCatalog.setState({ loadingMore: true })
  try {
    const more = await sourceById(sourceId).more(current.page.next)
    if (id !== request) return
    useCatalog.setState((s) => {
      const last = s.stack.at(-1)!
      const seen = new Set(last.page.books.map((b) => b.key))
      const page: CatalogPage = {
        ...last.page,
        books: [...last.page.books, ...more.books.filter((b) => !seen.has(b.key))],
        folders: [...last.page.folders, ...more.folders],
        next: more.next,
      }
      return { loadingMore: false, stack: [...s.stack.slice(0, -1), { ...last, page }] }
    })
  } catch (e) {
    if (id === request) useCatalog.setState({ loadingMore: false, error: errorMessage(e) })
  }
}

// ---------------------------------------------------------------------------
// Descargas
// ---------------------------------------------------------------------------

const setDownload = (key: string, state: DownloadState | null) =>
  useCatalog.setState((s) => {
    const downloads = { ...s.downloads }
    if (state) downloads[key] = state
    else delete downloads[key]
    return { downloads }
  })

/** Id del libro en la biblioteca si ya se descargó (y no se ha borrado). */
export function libraryIdOf(key: string, links: Record<string, string>, books: { id: string }[]): string | null {
  const id = links[key]
  return id && books.some((b) => b.id === id) ? id : null
}

export async function downloadBook(sourceId: string, book: CatalogBook) {
  if (useCatalog.getState().downloads[book.key]?.status === 'downloading') return
  setDownload(book.key, { status: 'preparing' })
  try {
    const source = sourceById(sourceId)
    const resolved = book.download ? book : await source.resolve?.(book)
    const download = resolved?.download
    if (!download) throw new Error(getT().catalog.noDownload)
    setDownload(book.key, { status: 'downloading', progress: null })
    const summary = await importFromUrl(download.url, download.fileName, book.title, (progress) =>
      setDownload(book.key, { status: 'downloading', progress }),
    )
    const added = summary.added[0] ?? summary.duplicates[0]
    if (!added) throw new Error(summary.failed[0]?.error ?? getT().catalog.addBookFailed)
    const { catalogLinks, set } = useSettings.getState()
    set('catalogLinks', { ...catalogLinks, [book.key]: added.id })
    setDownload(book.key, null)
  } catch (e) {
    setDownload(book.key, { status: 'error', message: errorMessage(e) })
  }
}


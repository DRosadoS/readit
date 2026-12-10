import type { OpdsCatalog } from '../stores/settings'
import { catalogFetch, catalogJson } from './net'
import { bestDownload, coverOf, feedToPage, fillTemplate, parseOpds, searchTemplate } from './opds'
import type { CatalogBook, CatalogPage, CatalogSource } from './types'

// ---------------------------------------------------------------------------
// Project Gutenberg: unos 80 000 libros de dominio público. Catálogo OPDS oficial.
// ---------------------------------------------------------------------------

const GUTENBERG = 'https://www.gutenberg.org'

const LANGUAGE_NAMES =
  'Spanish|English|French|German|Italian|Portuguese|Catalan|Galician|Basque|Latin|Greek|Ancient Greek|Dutch|Finnish|Swedish|Danish|Norwegian|Icelandic|Esperanto|Tagalog|Chinese|Japanese|Russian|Polish|Hungarian|Czech|Welsh|Irish|Hebrew|Arabic|Romanian|Bulgarian|Serbian|Croatian|Slovenian|Ukrainian|Occitan|Provençal|Middle English|Old English'
const LANGUAGE_SUFFIX = new RegExp(`(\\s*\\((?:${LANGUAGE_NAMES})\\))+\\s*$`)

/** «Don Quijote (Spanish)» → «Don Quijote». Gutenberg añade los idiomas al título. */
const cleanGutenbergTitle = (t: string) => t.replace(LANGUAGE_SUFFIX, '').trim()

/** En los resultados, el autor viene en <content>; si no hay autor, ahí pone «691 downloads». */
const gutenbergAuthor = (text: string) => (/^\d[\d,.]*\s+downloads?$/i.test(text.trim()) ? '' : text.trim())

function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// Gutenberg marca cada resultado con un icono según el tipo (libro, audiolibro, música…).
// Este es el del libro de texto: el resto no se puede leer en ReadIt.
const TEXT_ICON_HASH = 0x5b8361ae
const isTextEntry = (thumbnail: string | undefined) => !thumbnail?.startsWith('data:') || hashString(thumbnail) === TEXT_ICON_HASH

async function gutenbergPage(url: string): Promise<CatalogPage> {
  const feed = parseOpds(await catalogFetch(url), url)
  const books: CatalogBook[] = []
  for (const entry of feed.entries) {
    const n = /\/ebooks\/(\d+)/.exec(entry.id)?.[1]
    if (!n) continue
    if (!isTextEntry(entry.links.find((l) => l.rel === 'http://opds-spec.org/image/thumbnail')?.href)) continue
    books.push({
      key: `gutenberg:${n}`,
      title: cleanGutenbergTitle(entry.title),
      // En los resultados de búsqueda el autor viene en <content>
      author: entry.author || gutenbergAuthor(entry.summary),
      coverUrl: `${GUTENBERG}/cache/epub/${n}/pg${n}.cover.medium.jpg`,
      download: { url: `${GUTENBERG}/ebooks/${n}.epub3.images`, fileName: `pg${n}.epub`, format: 'EPUB' },
    })
  }
  const next = feed.links.find((l) => l.rel === 'next')?.href
  return { title: feed.title, books, folders: [], next }
}

const gutenbergSearch = (query: string, sort?: string) =>
  `${GUTENBERG}/ebooks/search.opds/?query=${encodeURIComponent(query)}${sort ? `&sort_order=${sort}` : ''}`

export const gutenberg: CatalogSource = {
  id: 'gutenberg',
  name: 'Project Gutenberg',
  description: 'Más de 75 000 clásicos de dominio público en decenas de idiomas.',
  languages: true,
  suggestions: ['Cervantes', 'Galdós', 'Shakespeare', 'Jane Austen', 'Julio Verne', 'Sherlock Holmes'],
  home: (language) => gutenbergPage(gutenbergSearch(language ? `l.${language}` : '', 'downloads')),
  search: (query, language) => gutenbergPage(gutenbergSearch(language ? `${query} l.${language}` : query)),
  more: gutenbergPage,
}

// ---------------------------------------------------------------------------
// Wikisource: biblioteca libre de la Wikipedia. El EPUB lo genera ws-export al pedirlo.
// ---------------------------------------------------------------------------

interface WikiSearch {
  continue?: { sroffset: number }
  query?: { search: { title: string; snippet: string }[] }
}

const wikiLang = (language: string) => (['es', 'en', 'fr', 'de', 'it', 'pt', 'ca'].includes(language) ? language : 'es')

async function wikisourceBatch(q: string, lang: string, offset: number) {
  const api =
    `https://${lang}.wikisource.org/w/api.php?action=query&list=search&format=json&formatversion=2` +
    `&srnamespace=0&srlimit=50&srprop=snippet&sroffset=${offset}&srsearch=${encodeURIComponent(q)}`
  const data = await catalogJson<WikiSearch>(api)
  return { results: data.query?.search ?? [], next: data.continue?.sroffset }
}

async function wikisourcePage(token: string): Promise<CatalogPage> {
  const parsed = JSON.parse(token) as { q: string; lang: string; offset: number }
  const { q, lang } = parsed
  let offset: number | undefined = parsed.offset
  // Muchos resultados son capítulos sueltos («Obra/Capítulo 3»): se piden más tandas hasta
  // tener una página razonable de obras completas
  const results: { title: string; snippet: string }[] = []
  for (let round = 0; round < 4 && offset !== undefined; round++) {
    const batch = await wikisourceBatch(q, lang, offset)
    results.push(...batch.results.filter((r) => !r.title.includes('/')))
    offset = batch.next
    if (results.length >= 20) break
  }
  const books: CatalogBook[] = results
    .map((r) => {
      const page = r.title.replace(/ /g, '_')
      const snippet = new DOMParser().parseFromString(r.snippet, 'text/html').body.textContent ?? ''
      return {
        key: `wikisource:${lang}:${page}`,
        title: r.title,
        author: 'Wikisource',
        summary: snippet.replace(/\s+/g, ' ').trim(),
        download: {
          url: `https://ws-export.wmcloud.org/?lang=${lang}&page=${encodeURIComponent(page)}&format=epub-3`,
          fileName: `${r.title.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80)}.epub`,
          format: 'EPUB',
          slow: true,
        },
      }
    })
  const next = offset !== undefined ? JSON.stringify({ q, lang, offset }) : undefined
  return { books, folders: [], next }
}

export const wikisource: CatalogSource = {
  id: 'wikisource',
  name: 'Wikisource',
  description: 'Obras libres transcritas por voluntarios. Muy completa en español; el EPUB se genera al descargar.',
  languages: true,
  suggestions: ['Bécquer', 'Lope de Vega', 'Calderón de la Barca', 'Rubén Darío', 'Lazarillo de Tormes', 'Quevedo'],
  home: async () => null,
  search: (query, language) => wikisourcePage(JSON.stringify({ q: query, lang: wikiLang(language), offset: 0 })),
  more: wikisourcePage,
}

// ---------------------------------------------------------------------------
// Catálogos OPDS que añade el usuario (Calibre, Kavita, bibliotecas…)
// ---------------------------------------------------------------------------

export function opdsSource(catalog: OpdsCatalog): CatalogSource {
  const id = `opds-${catalog.id}`
  let template: Promise<string | null> | null = null
  const open = async (url: string) => feedToPage(parseOpds(await catalogFetch(url), url), id)
  return {
    id,
    name: catalog.name,
    description: catalog.url,
    home: () => open(catalog.url),
    async search(query) {
      template ??= catalogFetch(catalog.url).then((xml) => searchTemplate(parseOpds(xml, catalog.url), catalogFetch))
      const t = await template.catch(() => null)
      if (!t) throw new Error('Este catálogo no permite buscar. Explóralo por secciones.')
      return open(fillTemplate(t, query))
    },
    more: open,
    open,
    async resolve(book) {
      if (!book.detailUrl) return book
      const feed = parseOpds(await catalogFetch(book.detailUrl), book.detailUrl)
      const entry = feed.entries.find((e) => bestDownload(e))
      if (!entry) throw new Error('Este libro no está disponible en un formato que ReadIt pueda abrir')
      return { ...book, download: bestDownload(entry), coverUrl: book.coverUrl ?? coverOf(entry) }
    },
  }
}

/** Comprueba que la dirección es un catálogo OPDS y devuelve su nombre. */
export async function probeOpds(url: string): Promise<string> {
  const feed = parseOpds(await catalogFetch(url), url)
  return feed.title || new URL(url).hostname
}

export const BUILTIN_SOURCES = [gutenberg, wikisource]

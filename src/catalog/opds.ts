// Lector de catálogos OPDS 1.x (Atom): el estándar de catálogos de libros que usan
// Project Gutenberg, Calibre, Kavita, bibliotecas… https://specs.opds.io/opds-1.2

import { getT } from '../i18n'
import type { CatalogBook, CatalogDownload, CatalogFolder, CatalogPage } from './types'

export interface OpdsLink {
  rel: string
  type: string
  href: string
  title?: string
}

export interface OpdsEntry {
  id: string
  title: string
  author: string
  summary: string
  language?: string
  links: OpdsLink[]
}

export interface OpdsFeed {
  title: string
  entries: OpdsEntry[]
  links: OpdsLink[]
}

const ACQUISITION = 'http://opds-spec.org/acquisition'

/** Tipos MIME que ReadIt sabe abrir, en orden de preferencia. */
const BOOK_TYPES: { type: string; ext: string; format: string }[] = [
  { type: 'application/epub+zip', ext: 'epub', format: 'EPUB' },
  { type: 'application/kepub+zip', ext: 'epub', format: 'EPUB' },
  { type: 'application/x-mobi8-ebook', ext: 'azw3', format: 'AZW3' },
  { type: 'application/vnd.amazon.ebook', ext: 'azw3', format: 'AZW3' },
  { type: 'application/x-mobipocket-ebook', ext: 'mobi', format: 'MOBI' },
  { type: 'application/x-fictionbook+xml', ext: 'fb2', format: 'FB2' },
  { type: 'application/fb2+zip', ext: 'fbz', format: 'FB2' },
  { type: 'application/vnd.comicbook+zip', ext: 'cbz', format: 'CBZ' },
  { type: 'application/x-cbz', ext: 'cbz', format: 'CBZ' },
]

const baseType = (type: string) => type.split(';')[0].trim().toLowerCase()
const isFeedType = (type: string) => baseType(type) === 'application/atom+xml'

/** Hijos directos con ese nombre local (sin importar el espacio de nombres). */
const children = (el: Element, name: string) => [...el.children].filter((c) => c.localName === name)
const childText = (el: Element, name: string) => children(el, name)[0]?.textContent?.trim() ?? ''

function plainText(el: Element | undefined): string {
  if (!el) return ''
  const type = el.getAttribute('type') ?? 'text'
  const raw = el.textContent ?? ''
  if (type === 'html') return new DOMParser().parseFromString(raw, 'text/html').body.textContent?.trim() ?? ''
  return raw.trim()
}

function readLinks(el: Element, base: string): OpdsLink[] {
  return children(el, 'link').flatMap((l) => {
    const href = l.getAttribute('href')
    if (!href) return []
    try {
      return [
        {
          rel: l.getAttribute('rel') ?? '',
          type: l.getAttribute('type') ?? '',
          href: new URL(href, base).href,
          title: l.getAttribute('title') ?? undefined,
        },
      ]
    } catch {
      return []
    }
  })
}

export function parseOpds(xml: string, base: string): OpdsFeed {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const root = doc.documentElement
  if (doc.querySelector('parsererror') || (root.localName !== 'feed' && root.localName !== 'entry')) {
    throw new Error(getT().catalog.notOpds)
  }
  const entryEls = root.localName === 'entry' ? [root] : children(root, 'entry')
  return {
    title: childText(root, 'title'),
    links: readLinks(root, base),
    entries: entryEls.map((e) => ({
      id: childText(e, 'id'),
      title: childText(e, 'title') || getT().common.untitled,
      author: children(e, 'author')
        .map((a) => childText(a, 'name'))
        .filter(Boolean)
        .join(', '),
      summary: plainText(children(e, 'summary')[0] ?? children(e, 'content')[0]),
      language: childText(e, 'language') || undefined,
      links: readLinks(e, base),
    })),
  }
}

export function bestDownload(entry: OpdsEntry): CatalogDownload | undefined {
  const acquisitions = entry.links.filter((l) => l.rel.startsWith(ACQUISITION))
  for (const t of BOOK_TYPES) {
    const link = acquisitions.find((l) => baseType(l.type) === t.type)
    if (link) {
      const safe = entry.title.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80).trim() || 'book'
      return { url: link.href, fileName: `${safe}.${t.ext}`, format: t.format }
    }
  }
  return undefined
}

export function coverOf(entry: OpdsEntry): string | undefined {
  const find = (rel: string) => entry.links.find((l) => l.rel === rel)?.href
  return find('http://opds-spec.org/image') ?? find('http://opds-spec.org/cover') ?? find('http://opds-spec.org/image/thumbnail')
}

export const nextLink = (feed: OpdsFeed) => feed.links.find((l) => l.rel === 'next')?.href

/** Convierte un feed en página de catálogo: libros (con descarga o con detalle) y secciones. */
export function feedToPage(feed: OpdsFeed, sourceId: string): CatalogPage {
  const books: CatalogBook[] = []
  const folders: CatalogFolder[] = []
  for (const entry of feed.entries) {
    const download = bestDownload(entry)
    const feedLink = entry.links.find((l) => isFeedType(l.type) && !l.rel.startsWith(ACQUISITION) && l.rel !== 'self')
    const hasAcquisition = entry.links.some((l) => l.rel.startsWith(ACQUISITION))
    const base = {
      key: `${sourceId}:${entry.id || entry.title}`,
      title: entry.title,
      author: entry.author,
      summary: entry.summary || undefined,
      language: entry.language,
      coverUrl: coverOf(entry),
    }
    if (download) books.push({ ...base, download })
    else if (hasAcquisition) continue // solo PDF, préstamo de pago… formatos que ReadIt no abre
    // Sin descarga directa: si parece un libro (autor o enlace a su ficha) se resuelve al descargar;
    // si no, es una sección del catálogo («Novedades», «Por autor»…)
    else if (feedLink && (entry.author || feedLink.type.includes('type=entry')))
      books.push({ ...base, detailUrl: feedLink.href })
    else if (feedLink) folders.push({ title: entry.title, url: feedLink.href, summary: entry.summary || undefined })
  }
  // Algunos catálogos repiten el mismo libro una vez por formato: basta con uno
  const unique = books.filter((b, i) => books.findIndex((o) => o.key === b.key) === i)
  return { title: feed.title, books: unique, folders, next: nextLink(feed) }
}

/** Plantilla de búsqueda OpenSearch del feed (con `{searchTerms}`), si la tiene. */
export async function searchTemplate(feed: OpdsFeed, fetchText: (url: string) => Promise<string>): Promise<string | null> {
  const search = feed.links.filter((l) => l.rel === 'search')
  const direct = search.find((l) => isFeedType(l.type) && l.href.includes('searchTerms'))
  if (direct) return decodeURI(direct.href)
  const osd = search.find((l) => baseType(l.type) === 'application/opensearchdescription+xml')
  if (!osd) return null
  const doc = new DOMParser().parseFromString(await fetchText(osd.href), 'application/xml')
  const urls = [...doc.getElementsByTagNameNS('*', 'Url')]
  const url = urls.find((u) => isFeedType(u.getAttribute('type') ?? '')) ?? urls[0]
  const template = url?.getAttribute('template')
  return template ? new URL(template, osd.href).href.replace(/%7B/gi, '{').replace(/%7D/gi, '}') : null
}

export function fillTemplate(template: string, query: string): string {
  return template.replace(/\{([^}]+)\}/g, (_, name: string) => (name.replace('?', '') === 'searchTerms' ? encodeURIComponent(query) : ''))
}

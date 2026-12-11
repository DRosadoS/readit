import type { BookMetadata, Contributor, LangMap } from 'foliate-js/view.js'
import { getLocale, getT } from '../i18n'

/** Título/nombre: puede ser un string o un mapa por idioma ({ es: '…', en: '…' }). Prefiere el idioma de la app. */
export function formatLangMap(x?: LangMap | null): string {
  if (!x) return ''
  if (typeof x === 'string') return x
  return x[getLocale()] ?? x.en ?? x[Object.keys(x)[0]] ?? ''
}

const formatOne = (c: Contributor | null | undefined): string =>
  !c ? '' : typeof c === 'string' ? c : formatLangMap(c.name)

/** Autor(es): string, objeto { name } o array de ambos → "A, B y C". */
export function formatContributors(c?: Contributor | Contributor[] | null): string {
  if (!c) return ''
  const list = (Array.isArray(c) ? c : [c])
    .map(formatOne)
    // Los EPUB de Wikisource ponen el espacio de nombres del wiki: «Autor:Gustavo Adolfo Bécquer»
    .map((s) => s.replace(/^(?:Autor|Author|Auteur|Autore|Autor\(a\)|Autor-in):\s*/i, '').trim())
    .filter(Boolean)
  return list.length ? new Intl.ListFormat(getLocale(), { style: 'long', type: 'conjunction' }).format(list) : ''
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(n) ? String.fromCodePoint(n) : m
    }
    return ENTITIES[code.toLowerCase()] ?? m
  })
}

/** Las descripciones de los EPUB suelen venir en HTML: se dejan en texto plano. */
export function stripHtml(s?: string | null): string | null {
  if (!s) return null
  const text = decodeEntities(
    s
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h\d)>/gi, '\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return text || null
}

export function titleFromFileName(name: string): string {
  return name
    .replace(/\.fb2\.zip$/i, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .trim()
}

export interface NormalizedMetadata {
  title: string
  author: string
  language: string | null
  publisher: string | null
  description: string | null
}

export function normalizeMetadata(meta: BookMetadata | undefined, fileName: string): NormalizedMetadata {
  const lang = meta?.language
  return {
    title: formatLangMap(meta?.title).trim() || titleFromFileName(fileName) || getT().common.untitled,
    author: formatContributors(meta?.author),
    language: (Array.isArray(lang) ? lang[0] : lang) || null,
    publisher: formatContributors(meta?.publisher) || null,
    description: stripHtml(meta?.description),
  }
}

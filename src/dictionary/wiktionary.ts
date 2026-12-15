import { catalogJson } from '../catalog/net'

/** One meaning of a word, as plain text. */
export interface Sense {
  definition: string
  example: string | null
  /** Base form when the meaning only points to it: "running" → "run". */
  lemma: string | null
}

export interface DictionaryEntry {
  partOfSpeech: string
  senses: Sense[]
}

export interface DictionaryResult {
  word: string
  /** Language of the word, named in English by Wiktionary. */
  language: string
  entries: DictionaryEntry[]
}

/** Response of the Wiktionary REST API: entries grouped by language code. */
export type WiktionaryResponse = Record<
  string,
  { partOfSpeech: string; language: string; definitions: { definition: string; examples?: string[] }[] }[]
>

const MAX_ENTRIES = 4
const MAX_SENSES = 4
const MAX_WORDS = 4

/** Is the selection short enough to be a dictionary term and not a sentence? */
export function isLookupTerm(text: string): boolean {
  const term = cleanTerm(text)
  return /\p{L}/u.test(term) && term.length <= 60 && term.split(' ').length <= MAX_WORDS
}

/** Removes the punctuation around a selection: «house,» → house. */
export function cleanTerm(text: string): string {
  return text
    .replace(/\u00ad/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
}

// DOMParser never runs scripts or loads images, so the HTML can be read safely
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body

const plain = (el: HTMLElement) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()

function parseSense({ definition, examples }: { definition: string; examples?: string[] }): Sense | null {
  const body = parse(definition)
  // Nested meanings also come as definitions of their own
  for (const el of body.querySelectorAll('style, script, ol, ul, dl')) el.remove()
  const text = plain(body)
  if (!text) return null
  return {
    definition: text,
    example: examples?.length ? plain(parse(examples[0])) || null : null,
    lemma: body.querySelector('.form-of-definition-link a')?.textContent?.trim() || null,
  }
}

/** Picks the book's language (or English, or the first one) and turns its entries into plain text. */
export function parseDefinitions(data: WiktionaryResponse, word: string, language: string | null): DictionaryResult | null {
  const wanted = language?.toLowerCase().split(/[-_]/)[0] ?? ''
  const groups = [data[wanted], data.en, ...Object.values(data)]
  for (const group of groups) {
    if (!Array.isArray(group)) continue
    const entries = group
      .map((e) => ({
        partOfSpeech: e.partOfSpeech,
        senses: e.definitions
          .map(parseSense)
          .filter((s) => s !== null)
          .slice(0, MAX_SENSES),
      }))
      .filter((e) => e.senses.length > 0)
      .slice(0, MAX_ENTRIES)
    if (entries.length) return { word, language: group[0].language, entries }
  }
  return null
}

export const wiktionaryUrl = (word: string) => `https://en.wiktionary.org/wiki/${encodeURIComponent(word.replace(/ /g, '_'))}`

const cache = new Map<string, DictionaryResult | null>()

/** Looks a word up in Wiktionary. Returns null when it has no entry. */
export async function lookUp(text: string, language: string | null): Promise<DictionaryResult | null> {
  const term = cleanTerm(text)
  const key = `${language ?? ''}:${term}`
  const cached = cache.get(key)
  if (cached !== undefined) return cached
  let result: DictionaryResult | null = null
  // Titles are case-sensitive: "House" at the start of a sentence is the entry "house"
  for (const word of new Set([term.toLowerCase(), term])) {
    try {
      const url = `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(word.replace(/ /g, '_'))}`
      result = parseDefinitions(await catalogJson<WiktionaryResponse>(url), word, language)
    } catch (e) {
      if (!String(e).includes('ERR:http_status:404')) throw e
    }
    if (result) break
  }
  cache.set(key, result)
  return result
}

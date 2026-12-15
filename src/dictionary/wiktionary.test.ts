// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { cleanTerm, isLookupTerm, lookUp, parseDefinitions, type WiktionaryResponse } from './wiktionary'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke }))

const DATA: WiktionaryResponse = {
  en: [
    {
      partOfSpeech: 'Verb',
      language: 'English',
      definitions: [
        {
          definition:
            '<span class="form-of-definition"><a href="/wiki/x">present participle</a> of <span class="form-of-definition-link"><i><a href="/wiki/run#English">run</a></i></span></span>',
        },
        { definition: '' },
      ],
    },
    {
      partOfSpeech: 'Adjective',
      language: 'English',
      definitions: [
        { definition: 'Moving at a run.\n<ol><li>Of a horse.</li></ol>' },
        { definition: '<a href="/wiki/present">Present</a>, current.', examples: ['<b>running</b> month'] },
      ],
    },
  ],
  es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'jogging' }] }],
}

describe('dictionary', () => {
  it('removes the punctuation around a word', () => {
    expect(cleanTerm(' «House», ')).toBe('House')
    expect(cleanTerm("don't.")).toBe("don't")
  })

  it('tells terms from sentences', () => {
    expect(isLookupTerm('kick the bucket')).toBe(true)
    expect(isLookupTerm('She never told him about it')).toBe(false)
    expect(isLookupTerm('…')).toBe(false)
  })

  it('reads definitions as plain text, with example and base form', () => {
    const result = parseDefinitions(DATA, 'running', 'en-GB')!
    expect(result.language).toBe('English')
    expect(result.entries[0].senses).toEqual([{ definition: 'present participle of run', example: null, lemma: 'run' }])
    expect(result.entries[1].senses).toEqual([
      { definition: 'Moving at a run.', example: null, lemma: null },
      { definition: 'Present, current.', example: 'running month', lemma: null },
    ])
  })

  it("prefers the book's language and falls back to English", () => {
    expect(parseDefinitions(DATA, 'running', 'es')?.language).toBe('Spanish')
    expect(parseDefinitions(DATA, 'running', 'de')?.language).toBe('English')
    expect(parseDefinitions({}, 'running', 'en')).toBeNull()
  })

  it('returns null for a missing word and reports other errors', async () => {
    invoke.mockRejectedValue('ERR:http_status:404 Not Found')
    expect(await lookUp('Zzqxw', 'en')).toBeNull()
    expect(invoke).toHaveBeenCalledTimes(2)
    invoke.mockRejectedValue('ERR:connect')
    await expect(lookUp('house', 'en')).rejects.toBe('ERR:connect')
  })
})

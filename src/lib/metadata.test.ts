import { describe, expect, it } from 'vitest'
import { formatContributors, formatLangMap, normalizeMetadata, stripHtml, titleFromFileName } from './metadata'

describe('autores de Wikisource', () => {
  it('quita el prefijo «Autor:»', () => {
    expect(formatContributors({ name: 'Autor:Gustavo Adolfo Bécquer' })).toBe('Gustavo Adolfo Bécquer')
    expect(formatContributors(['Author:Jane Austen', 'Autor: Lope de Vega'])).toBe('Jane Austen y Lope de Vega')
  })
})

describe('formatLangMap', () => {
  it('acepta strings y mapas de idioma (prefiere español)', () => {
    expect(formatLangMap('Hola')).toBe('Hola')
    expect(formatLangMap({ en: 'Hello', es: 'Hola' })).toBe('Hola')
    expect(formatLangMap({ fr: 'Bonjour' })).toBe('Bonjour')
    expect(formatLangMap(undefined)).toBe('')
  })
})

describe('formatContributors', () => {
  it('une varios autores con la conjunción española', () => {
    expect(formatContributors(['Ana', { name: 'Luis' }, { name: { es: 'Eva' } }])).toBe('Ana, Luis y Eva')
  })
  it('ignora entradas vacías', () => {
    expect(formatContributors([' ', { name: '' }, 'Cervantes'])).toBe('Cervantes')
    expect(formatContributors(undefined)).toBe('')
  })
})

describe('stripHtml', () => {
  it('convierte la descripción HTML en texto plano', () => {
    expect(stripHtml('<p>Primera &amp; <b>única</b></p><p>Segunda&#33;</p>')).toBe('Primera & única\n\nSegunda!')
    expect(stripHtml('<div>  </div>')).toBeNull()
    expect(stripHtml(null)).toBeNull()
  })
})

describe('normalizeMetadata', () => {
  it('usa el nombre del archivo si no hay título', () => {
    expect(titleFromFileName('Mi_libro.fb2.zip')).toBe('Mi libro')
    const meta = normalizeMetadata({ author: 'Autora', language: ['es', 'en'] }, 'el_quijote.epub')
    expect(meta).toEqual({
      title: 'el quijote',
      author: 'Autora',
      language: 'es',
      publisher: null,
      description: null,
    })
  })
})

describe('formatPercent', () => {
  it('no muestra 100 % antes del final', async () => {
    const { formatPercent } = await import('./format')
    expect(formatPercent(0.9956).replace(/\s/g, ' ')).toBe('99 %')
    expect(formatPercent(1).replace(/\s/g, ' ')).toBe('100 %')
    expect(formatPercent(0.031).replace(/\s/g, ' ')).toBe('3 %')
    expect(formatPercent(0.29).replace(/\s/g, ' ')).toBe('29 %')
  })
})

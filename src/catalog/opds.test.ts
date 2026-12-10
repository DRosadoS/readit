// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { feedToPage, fillTemplate, parseOpds } from './opds'

const FEED = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/terms/">
  <title>Mi Calibre</title>
  <link rel="next" type="application/atom+xml;profile=opds-catalog" href="?page=2"/>
  <link rel="search" type="application/atom+xml" href="/opds/search/{searchTerms}"/>
  <entry>
    <id>urn:uuid:1</id>
    <title>Niebla</title>
    <author><name>Miguel de Unamuno</name></author>
    <dc:language>es</dc:language>
    <summary type="html">&lt;p&gt;Una &lt;b&gt;nivola&lt;/b&gt;&lt;/p&gt;</summary>
    <link rel="http://opds-spec.org/acquisition" type="application/pdf" href="/get/1.pdf"/>
    <link rel="http://opds-spec.org/acquisition" type="application/x-mobipocket-ebook" href="/get/1.mobi"/>
    <link rel="http://opds-spec.org/acquisition" type="application/epub+zip" href="/get/1.epub"/>
    <link rel="http://opds-spec.org/image" type="image/jpeg" href="/cover/1.jpg"/>
  </entry>
  <entry>
    <id>urn:uuid:2</id>
    <title>Solo PDF</title>
    <link rel="http://opds-spec.org/acquisition" type="application/pdf" href="/get/2.pdf"/>
  </entry>
  <entry>
    <id>nav:authors</id>
    <title>Por autor</title>
    <content type="text">Todos los autores</content>
    <link rel="subsection" type="application/atom+xml;profile=opds-catalog;kind=navigation" href="/opds/authors"/>
  </entry>
</feed>`

describe('OPDS', () => {
  const base = 'https://libros.example/opds/'
  const feed = parseOpds(FEED, base)

  it('lee el feed, los autores, el idioma y resume el HTML', () => {
    expect(feed.title).toBe('Mi Calibre')
    expect(feed.entries[0]).toMatchObject({ title: 'Niebla', author: 'Miguel de Unamuno', language: 'es', summary: 'Una nivola' })
  })

  it('elige EPUB, descarta lo que ReadIt no abre y separa las secciones', () => {
    const page = feedToPage(feed, 'opds-x')
    expect(page.books).toHaveLength(1)
    expect(page.books[0].download).toEqual({ url: 'https://libros.example/get/1.epub', fileName: 'Niebla.epub', format: 'EPUB' })
    expect(page.books[0].coverUrl).toBe('https://libros.example/cover/1.jpg')
    expect(page.folders).toEqual([{ title: 'Por autor', url: 'https://libros.example/opds/authors', summary: 'Todos los autores' }])
    expect(page.next).toBe('https://libros.example/opds/?page=2')
  })

  it('rellena plantillas OpenSearch', () => {
    expect(fillTemplate('https://x/s?q={searchTerms}&p={startPage?}', 'don quijote')).toBe('https://x/s?q=don%20quijote&p=')
  })

  it('rechaza lo que no es OPDS', () => {
    expect(() => parseOpds('<html><body>hola</body></html>', base)).toThrow('no es un catálogo OPDS')
  })
})

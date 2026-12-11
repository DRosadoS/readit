import { describe, expect, it } from 'vitest'
import type { Annotation } from '../db/types'
import { annotationsToMarkdown } from './annotationsExport'

const ann = (over: Partial<Annotation>): Annotation => ({
  id: 'id',
  book_id: 'b',
  kind: 'highlight',
  cfi: 'epubcfi(/6/2!/4/2)',
  color: 'yellow',
  style: 'highlight',
  text: null,
  note: null,
  chapter: null,
  created_at: 0,
  updated_at: 0,
  ...over,
})

describe('annotationsToMarkdown', () => {
  it('agrupa subrayados por capítulo e incluye notas y marcadores', () => {
    const md = annotationsToMarkdown(
      { title: 'Libro', author: 'Autora' },
      [
        ann({ chapter: 'Uno', text: 'Primera cita' }),
        ann({ chapter: 'Uno', text: 'Segunda', note: 'Mi nota' }),
        ann({ chapter: 'Dos', text: 'Tercera' }),
        ann({ kind: 'bookmark', chapter: 'Dos', text: 'Inicio de página' }),
      ],
      Date.UTC(2026, 11, 10, 12),
    )
    expect(md).toContain('# Libro\n\n*Autora*')
    expect(md.match(/### Uno/g)).toHaveLength(1)
    expect(md).toContain('> Primera cita\n\n> Segunda\n\nMi nota')
    expect(md).toContain('### Dos\n\n> Tercera')
    expect(md).toContain('## Bookmarks\n\n- Dos — “Inicio de página…”')
    expect(md).toContain('## Highlights and notes')
  })
})

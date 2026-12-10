import { describe, expect, it } from 'vitest'
import { DEFAULT_READER } from '../stores/settings'
import { buildReaderCSS, rendererAttributes } from './readerStyles'
import { THEMES } from './themes'

describe('buildReaderCSS', () => {
  it('aplica fondo, color y tamaño del tema en <html>', () => {
    const css = buildReaderCSS({ ...DEFAULT_READER, fontSize: 21 }, THEMES.sepia)
    expect(css).toContain(`background-color: ${THEMES.sepia.bg} !important`)
    expect(css).toContain('font-size: 21px !important')
    expect(css).toContain('color-scheme: light')
  })

  it('solo fuerza colores del texto en temas oscuros', () => {
    expect(buildReaderCSS(DEFAULT_READER, THEMES.light)).not.toContain('color: inherit !important;\n  background-color: transparent')
    const dark = buildReaderCSS(DEFAULT_READER, THEMES.dark)
    expect(dark).toContain('color-scheme: dark')
    expect(dark).toContain(`color: ${THEMES.dark.link} !important`)
  })

  it('respeta la fuente original o la sustituye', () => {
    expect(buildReaderCSS({ ...DEFAULT_READER, font: 'original' }, THEMES.light)).not.toContain('font-family')
    expect(buildReaderCSS({ ...DEFAULT_READER, font: 'literata' }, THEMES.light)).toContain('font-family: "Readit Literata"')
  })

  it('justificado y guiones según los ajustes', () => {
    const css = buildReaderCSS({ ...DEFAULT_READER, justify: false, hyphenate: false }, THEMES.light)
    expect(css).toContain('text-align: start')
    expect(css).toContain('hyphens: manual')
  })
})

describe('rendererAttributes', () => {
  it('traduce márgenes, columnas y modo de lectura', () => {
    expect(rendererAttributes({ ...DEFAULT_READER, margin: 'wide', columns: 'single', flow: 'scrolled' })).toEqual({
      flow: 'scrolled',
      gap: '11%',
      margin: '56px',
      'max-inline-size': '600px',
      'max-column-count': '1',
    })
  })
})

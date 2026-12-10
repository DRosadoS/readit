import type { ReaderSettings } from '../stores/settings'
import { FONTS, MARGINS, type ThemeColors } from './themes'

/**
 * CSS que se inyecta en cada sección del libro con `renderer.setStyles()`.
 * El fondo se pone en <html> porque el paginador de foliate-js copia ese fondo
 * a los márgenes de la página.
 */
export function buildReaderCSS(s: ReaderSettings, theme: ThemeColors, fontFaces = ''): string {
  const family = FONTS[s.font].family
  const hyphens = s.hyphenate ? 'auto' : 'manual'

  const darkOverrides = theme.dark
    ? `
body *:not(a):not(a *) {
  color: inherit !important;
  background-color: transparent !important;
  border-color: color-mix(in srgb, currentColor 30%, transparent) !important;
}
a, a * {
  color: ${theme.link} !important;
}
img, svg, video {
  filter: brightness(0.9);
}`
    : ''

  const fontOverride = family
    ? `
body, body *:not(code, pre, kbd, samp, tt, code *, pre *) {
  font-family: ${family} !important;
}`
    : ''

  return `@namespace epub "http://www.idpf.org/2007/ops";
${fontFaces}
html {
  color-scheme: ${theme.dark ? 'dark' : 'light'};
  background-color: ${theme.bg} !important;
  color: ${theme.fg} !important;
  font-size: ${s.fontSize}px !important;
}
body {
  background: none !important;
  color: inherit !important;
  font-size: 1rem !important;
}
${darkOverrides}
${fontOverride}
p, li, blockquote, dd {
  line-height: ${s.lineHeight} !important;
  text-align: ${s.justify ? 'justify' : 'start'};
  -webkit-hyphens: ${hyphens};
  hyphens: ${hyphens};
  hanging-punctuation: allow-end last;
  widows: 2;
  orphans: 2;
}
[align="left"] { text-align: left; }
[align="right"] { text-align: right; }
[align="center"] { text-align: center; }
[align="justify"] { text-align: justify; }
pre {
  white-space: pre-wrap !important;
}
aside[epub|type~="endnote"],
aside[epub|type~="footnote"],
aside[epub|type~="note"],
aside[epub|type~="rearnote"] {
  display: none;
}
::selection {
  background: ${theme.dark ? 'rgb(255 160 90 / 0.35)' : 'rgb(232 89 12 / 0.22)'};
}
`
}

/** Atributos del paginador de foliate-js según los ajustes. */
export function rendererAttributes(s: ReaderSettings): Record<string, string> {
  const m = MARGINS[s.margin]
  return {
    flow: s.flow,
    gap: `${m.gap}%`,
    margin: '56px',
    'max-inline-size': `${m.maxInline}px`,
    'max-column-count': s.columns === 'single' ? '1' : '2',
  }
}

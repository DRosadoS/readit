// Fuentes incluidas en la app (licencia OFL) para usarlas dentro del libro.
// El contenido del libro vive en iframes con URL blob:, así que las @font-face
// necesitan URLs absolutas del origen de la app.
import atk400i from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-italic.woff2?url'
import atk400 from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal.woff2?url'
import atk700i from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-italic.woff2?url'
import atk700 from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal.woff2?url'
import atkExt400 from '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-ext-400-normal.woff2?url'
import litExtItalic from '@fontsource-variable/literata/files/literata-latin-ext-wght-italic.woff2?url'
import litExtNormal from '@fontsource-variable/literata/files/literata-latin-ext-wght-normal.woff2?url'
import litItalic from '@fontsource-variable/literata/files/literata-latin-wght-italic.woff2?url'
import litNormal from '@fontsource-variable/literata/files/literata-latin-wght-normal.woff2?url'

const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
const LATIN_EXT =
  'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'

const abs = (url: string) => new URL(url, window.location.href).href

const face = (family: string, url: string, style: string, weight: string, range: string) => `
@font-face {
  font-family: "${family}";
  font-style: ${style};
  font-weight: ${weight};
  font-display: block;
  src: url("${abs(url)}") format("woff2");
  unicode-range: ${range};
}`

let cached: string | undefined

export function fontFaceCSS(): string {
  return (cached ??= [
    face('Readit Literata', litNormal, 'normal', '200 900', LATIN),
    face('Readit Literata', litExtNormal, 'normal', '200 900', LATIN_EXT),
    face('Readit Literata', litItalic, 'italic', '200 900', LATIN),
    face('Readit Literata', litExtItalic, 'italic', '200 900', LATIN_EXT),
    face('Readit Atkinson', atk400, 'normal', '400', LATIN),
    face('Readit Atkinson', atkExt400, 'normal', '400', LATIN_EXT),
    face('Readit Atkinson', atk400i, 'italic', '400', LATIN),
    face('Readit Atkinson', atk700, 'normal', '700', LATIN),
    face('Readit Atkinson', atk700i, 'italic', '700', LATIN),
  ].join('\n'))
}

/** Un libro tal como lo muestra el catálogo (todavía no está en la biblioteca). */
export interface CatalogBook {
  /** Clave estable y única entre catálogos: `${fuente}:${id}`. Sirve para saber si ya se descargó. */
  key: string
  title: string
  author: string
  summary?: string
  language?: string
  /** URL de la portada (http(s) o data:). */
  coverUrl?: string
  download?: CatalogDownload
  /** Si no trae enlace de descarga directo: feed OPDS con el detalle del libro. */
  detailUrl?: string
}

export interface CatalogDownload {
  url: string
  /** Nombre con la extensión correcta: decide el formato al importarlo. */
  fileName: string
  /** Formato legible («EPUB», «MOBI»…). */
  format: string
  /** El servidor genera el archivo al pedirlo y tarda (Wikisource). */
  slow?: boolean
}

/** Sección navegable de un catálogo OPDS («Novedades», «Por autor»…). */
export interface CatalogFolder {
  title: string
  url: string
  summary?: string
}

export interface CatalogPage {
  title?: string
  books: CatalogBook[]
  folders: CatalogFolder[]
  /** Token o URL para cargar más resultados. */
  next?: string
}

export interface CatalogSource {
  id: string
  name: string
  description: string
  /** Muestra el selector de idioma. */
  languages?: boolean
  /** Búsquedas de ejemplo cuando no se ha buscado nada. */
  suggestions?: string[]
  /** Página inicial (destacados, populares…). `null` si la fuente solo funciona buscando. */
  home(language: string): Promise<CatalogPage | null>
  search(query: string, language: string): Promise<CatalogPage>
  more(next: string): Promise<CatalogPage>
  /** Abre una sección (solo catálogos OPDS). */
  open?(url: string): Promise<CatalogPage>
  /** Completa el enlace de descarga de un libro que solo trae `detailUrl`. */
  resolve?(book: CatalogBook): Promise<CatalogBook>
}

export const LANGUAGES: { id: string; label: string }[] = [
  { id: 'es', label: 'Español' },
  { id: 'en', label: 'Inglés' },
  { id: 'fr', label: 'Francés' },
  { id: 'de', label: 'Alemán' },
  { id: 'it', label: 'Italiano' },
  { id: 'pt', label: 'Portugués' },
  { id: 'ca', label: 'Catalán' },
  { id: '', label: 'Todos los idiomas' },
]

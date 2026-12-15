// Filas tal y como se guardan en SQLite (snake_case = columnas de la tabla).

export type BookStatus = 'none' | 'want' | 'reading' | 'finished'

export interface Book {
  id: string
  hash: string
  title: string
  author: string
  language: string | null
  publisher: string | null
  description: string | null
  format: string
  /** Relative to the app data directory: "library/<hash>.<format>". */
  file_path: string
  /** Relative to the app data directory: "covers/<id>.jpg". */
  cover_path: string | null
  added_at: number
  last_opened_at: number | null
  progress: number
  location_cfi: string | null
  status: BookStatus
  finished_at: number | null
}

export type AnnotationKind = 'highlight' | 'bookmark'
export type HighlightStyle = 'highlight' | 'underline'
export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink' | 'purple'

export interface Annotation {
  id: string
  book_id: string
  kind: AnnotationKind
  cfi: string
  color: HighlightColor | null
  style: HighlightStyle | null
  text: string | null
  note: string | null
  chapter: string | null
  created_at: number
  updated_at: number
}

export interface Collection {
  id: string
  name: string
  sort_order: number
  created_at: number
}

export interface CollectionBook {
  collection_id: string
  book_id: string
  added_at: number
}

export interface ReadingSession {
  id: string
  book_id: string | null
  started_at: number
  ended_at: number
  seconds: number
  start_fraction: number | null
  end_fraction: number | null
}

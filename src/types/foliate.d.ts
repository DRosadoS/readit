// Tipos mínimos para foliate-js (no trae tipos propios; es JS sin build).
// Reflejan la API real de src/vendor/foliate-js/{view,overlayer,epubcfi}.js.

declare module 'foliate-js/view.js' {
  export type LangMap = string | Record<string, string>
  export type Contributor = string | { name?: LangMap; role?: string | string[] }

  export interface TocItem {
    id?: number
    label: string
    href: string
    subitems?: TocItem[] | null
  }

  export interface BookMetadata {
    title?: LangMap
    subtitle?: LangMap
    author?: Contributor | Contributor[]
    language?: string | string[]
    publisher?: Contributor
    description?: string
    identifier?: string
    published?: string
  }

  export interface BookSection {
    id?: string
    linear?: string
    cfi?: string
    size?: number
  }

  export interface FoliateBook {
    metadata?: BookMetadata
    toc?: TocItem[]
    pageList?: TocItem[]
    sections: BookSection[]
    dir?: string
    rendition?: { layout?: string }
    getCover?(): Promise<Blob | null>
    destroy?(): void
  }

  export interface Excerpt {
    pre: string
    match: string
    post: string
  }

  export interface RelocateDetail {
    fraction?: number
    section?: { current: number; total: number }
    location?: { current: number; next: number; total: number }
    time?: { section: number; total: number }
    tocItem?: TocItem | null
    pageItem?: TocItem | null
    cfi: string
    range?: Range
  }

  export interface Renderer extends HTMLElement {
    setStyles?(css: string | [string, string]): void
    /** Última página de la última sección (solo en el paginador). */
    readonly atEnd?: boolean
    next(distance?: number): Promise<void>
    prev(distance?: number): Promise<void>
    getContents(): { index: number; doc: Document }[]
    focusView?(): void
  }

  export interface SearchOptions {
    query: string
    index?: number
    matchCase?: boolean
    matchDiacritics?: boolean
    matchWholeWords?: boolean
    draw?: (rects: DOMRectList, options?: Record<string, unknown>) => SVGElement
    drawOptions?: Record<string, unknown>
  }

  export type SearchResult =
    | 'done'
    | { progress: number }
    | { label: string; subitems: { cfi: string; excerpt: Excerpt }[] }

  export class View extends HTMLElement {
    book: FoliateBook
    renderer: Renderer
    lastLocation: RelocateDetail | null
    isFixedLayout: boolean
    open(book: File | Blob | string | FoliateBook): Promise<void>
    close(): void
    init(opts: { lastLocation?: string | null; showTextStart?: boolean }): Promise<void>
    goTo(target: string | number | { fraction: number }): Promise<unknown>
    goToFraction(frac: number): Promise<void>
    next(distance?: number): Promise<void>
    prev(distance?: number): Promise<void>
    goLeft(): Promise<void>
    goRight(): Promise<void>
    getCFI(index: number, range?: Range): string
    resolveCFI(cfi: string): { index: number; anchor: unknown }
    addAnnotation(a: { value: string }, remove?: boolean): Promise<{ index: number; label: string } | undefined>
    deleteAnnotation(a: { value: string }): Promise<unknown>
    search(opts: SearchOptions): AsyncGenerator<SearchResult>
    clearSearch(): void
    deselect(): void
  }

  export function makeBook(file: File | Blob | string): Promise<FoliateBook>
}

declare module 'foliate-js/overlayer.js' {
  type DrawFn = (rects: DOMRectList, options?: Record<string, unknown>) => SVGElement
  export class Overlayer {
    static highlight: DrawFn
    static underline: DrawFn
    static outline: DrawFn
    static squiggly: DrawFn
  }
}

declare module 'foliate-js/footnotes.js' {
  import type { FoliateBook } from 'foliate-js/view.js'
  export class FootnoteHandler extends EventTarget {
    detectFootnotes: boolean
    handle(book: FoliateBook, e: Event): Promise<void> | undefined
  }
}

declare module 'foliate-js/epubcfi.js' {
  export function compare(a: string, b: string): number
  export function collapse(cfi: string, toEnd?: boolean): string
}

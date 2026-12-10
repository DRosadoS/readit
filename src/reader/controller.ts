import type { RelocateDetail, SearchResult, View } from 'foliate-js/view.js'
import { collapse, compare } from 'foliate-js/epubcfi.js'
import type { Annotation } from '../db/types'
import type { ReaderSettings } from '../stores/settings'
import { fontFaceCSS } from './fonts'
import { buildReaderCSS, rendererAttributes } from './readerStyles'
import { elevatedTheme, HIGHLIGHT_COLORS, type ThemeColors } from './themes'

export interface SelectionInfo {
  index: number
  range: Range
  cfi: string
  text: string
  rect: DOMRect
}

export interface AnnotationClick {
  annotation: Annotation
  rect: DOMRect
}

export interface SearchGroup {
  label: string
  subitems: { cfi: string; excerpt: { pre: string; match: string; post: string } }[]
}

export interface ControllerEvents {
  relocate(detail: RelocateDetail): void
  selection(sel: SelectionInfo | null): void
  annotationClick(info: AnnotationClick): void
  /** Movimiento del ratón en coordenadas de la ventana (también dentro del libro). */
  pointerMove(x: number, y: number): void
  activity(): void
  centerTap(): void
  /** Atajos de la app. Devuelve true si se ha gestionado la tecla. */
  shortcut(e: KeyboardEvent): boolean
  externalLink(href: string): void
}

type OverlayerModule = typeof import('foliate-js/overlayer.js')

/** Une el rectángulo de un rango del iframe con la posición del iframe en la ventana. */
function outerRect(doc: Document, rect: DOMRect): DOMRect {
  const frame = doc.defaultView?.frameElement?.getBoundingClientRect()
  return frame ? new DOMRect(frame.left + rect.left, frame.top + rect.top, rect.width, rect.height) : rect
}

/** Color de las coincidencias de búsqueda (el violeta primario de ReadIt). */
const SEARCH_COLOR = '#8b5cf6'

const segmenters = new Map<string, Intl.Segmenter>()

/** Amplía el rango para no cortar palabras por los extremos. Devuelve si lo ha cambiado. */
function snapToWords(range: Range, lang: string): boolean {
  let seg = segmenters.get(lang)
  if (!seg) {
    try {
      seg = new Intl.Segmenter(lang || undefined, { granularity: 'word' })
    } catch {
      seg = new Intl.Segmenter(undefined, { granularity: 'word' })
    }
    segmenters.set(lang, seg)
  }
  let changed = false
  const { startContainer: sc, startOffset: so, endContainer: ec, endOffset: eo } = range
  if (sc.nodeType === Node.TEXT_NODE && so > 0) {
    const word = seg.segment(sc.textContent ?? '').containing(so)
    if (word?.isWordLike && word.index < so) {
      range.setStart(sc, word.index)
      changed = true
    }
  }
  if (ec.nodeType === Node.TEXT_NODE && eo > 0) {
    const text = ec.textContent ?? ''
    const word = seg.segment(text).containing(eo - 1)
    const end = word ? word.index + word.segment.length : eo
    if (word?.isWordLike && end > eo && end <= text.length) {
      range.setEnd(ec, end)
      changed = true
    }
  }
  return changed
}

/** Envuelve <foliate-view> (foliate-js) y conecta sus eventos con la interfaz de React. */
export class ReaderController {
  view: View | null = null
  #host: HTMLElement
  #events: ControllerEvents
  #overlayer: OverlayerModule['Overlayer'] | null = null
  #annotations = new Map<string, Annotation>() // highlights por CFI
  #sectionIndex = new Map<string, number>()
  #flow: ReaderSettings['flow'] = 'paginated'
  #destroyed = false
  #annotationClicked = false
  #lastWheelEvent = 0
  #lastWheelTurn = 0
  #styles: { settings: ReaderSettings; theme: ThemeColors } | null = null
  #footnoteBox: HTMLDivElement | null = null
  #footnoteView: View | null = null
  #footnoteAnchor: DOMRect | null = null

  constructor(host: HTMLElement, events: ControllerEvents) {
    this.#host = host
    this.#events = events
  }

  async open(file: File) {
    await import('foliate-js/view.js')
    this.#overlayer = (await import('foliate-js/overlayer.js')).Overlayer
    if (this.#destroyed) return

    const view = document.createElement('foliate-view') as View
    view.setAttribute('autohide-cursor', '')
    view.style.cssText = 'display:block;width:100%;height:100%'
    this.#host.append(view)
    this.view = view

    view.addEventListener('load', (e) => this.#onLoad((e as CustomEvent).detail))
    view.addEventListener('relocate', (e) => this.#events.relocate((e as CustomEvent<RelocateDetail>).detail))
    view.addEventListener('create-overlay', (e) => this.#drawSection((e as CustomEvent<{ index: number }>).detail.index))
    view.addEventListener('draw-annotation', (e) => this.#onDrawAnnotation((e as CustomEvent).detail))
    view.addEventListener('show-annotation', (e) => this.#onShowAnnotation((e as CustomEvent).detail))
    view.addEventListener('external-link', (e) => {
      e.preventDefault()
      // Solo web y correo: nunca javascript:, data:, file:, etc. que vengan del libro
      const href = (e as CustomEvent<{ href_: string }>).detail.href_.trim()
      if (/^(https?|mailto):/i.test(href)) this.#events.externalLink(href)
    })
    view.addEventListener('wheel', this.#onWheel, { passive: false })
    view.addEventListener('mousemove', (e) => this.#events.pointerMove(e.clientX, e.clientY))

    // Notas al pie: se muestran en un popover en lugar de saltar a otra página
    const { FootnoteHandler } = await import('foliate-js/footnotes.js')
    const footnotes = new FootnoteHandler()
    footnotes.addEventListener('before-render', (e) => this.#mountFootnote((e as CustomEvent<{ view: View }>).detail.view))
    footnotes.addEventListener('render', () => {
      if (this.#footnoteBox) this.#footnoteBox.style.visibility = 'visible'
    })
    view.addEventListener('link', (e) => {
      const { a } = (e as CustomEvent<{ a: HTMLAnchorElement }>).detail
      this.#footnoteAnchor = outerRect(a.ownerDocument, a.getBoundingClientRect())
      footnotes.handle(view.book, e)?.catch((err) => {
        console.warn('No se pudo mostrar la nota', err)
        this.closeFootnote()
      })
    })

    await view.open(file)
  }

  #mountFootnote(fv: View) {
    this.closeFootnote()
    const anchor = this.#footnoteAnchor ?? new DOMRect(innerWidth / 2, innerHeight / 2, 0, 0)
    const width = Math.min(460, innerWidth - 32)
    const height = 220
    const left = Math.max(16, Math.min(innerWidth - width - 16, anchor.left + anchor.width / 2 - width / 2))
    const below = anchor.bottom + 10
    const top = below + height > innerHeight - 16 ? Math.max(16, anchor.top - height - 10) : below

    const box = document.createElement('div')
    box.className = 'footnote-pop'
    Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` })
    fv.style.cssText = 'display:block;width:100%;height:100%'
    // Enlaces dentro de la nota (p. ej. "volver"): navegar en el libro y cerrar
    fv.addEventListener('link', (e) => {
      e.preventDefault()
      const { href } = (e as CustomEvent<{ href: string }>).detail
      this.closeFootnote()
      void this.view?.goTo(href)
    })
    box.append(fv)
    ;(this.#host.parentElement ?? this.#host).append(box)
    this.#footnoteBox = box
    this.#footnoteView = fv

    fv.renderer.setAttribute('flow', 'scrolled')
    fv.renderer.setAttribute('margin', '0px')
    fv.renderer.setAttribute('gap', '6%')
    if (this.#styles) {
      const { settings, theme } = this.#styles
      const card = elevatedTheme(theme)
      box.style.background = card.bg
      const fontSize = Math.round(settings.fontSize * 0.9)
      fv.renderer.setStyles?.(buildReaderCSS({ ...settings, fontSize, justify: false }, card, fontFaceCSS()))
    }
  }

  /** Cierra la nota al pie abierta. Devuelve true si había una. */
  closeFootnote(): boolean {
    if (!this.#footnoteBox) return false
    try {
      this.#footnoteView?.close()
    } catch {
      /* ignore */
    }
    this.#footnoteBox.remove()
    this.#footnoteBox = null
    this.#footnoteView = null
    return true
  }

  /** Va a la última posición guardada o al inicio del texto. */
  async init(lastLocation: string | null) {
    await this.view?.init({ lastLocation, showTextStart: true })
  }

  get book() {
    return this.view?.book ?? null
  }

  applySettings(settings: ReaderSettings, theme: ThemeColors) {
    const view = this.view
    if (!view?.renderer) return
    this.#styles = { settings, theme }
    this.#flow = settings.flow
    for (const [k, v] of Object.entries(rendererAttributes(settings))) view.renderer.setAttribute(k, v)
    view.renderer.setAttribute('animated', '')
    view.renderer.setStyles?.(buildReaderCSS(settings, theme, fontFaceCSS()))
    this.#host.style.setProperty('--overlayer-highlight-opacity', theme.dark ? '0.4' : '0.32')
    this.#host.style.setProperty('--overlayer-highlight-blend-mode', theme.dark ? 'normal' : 'multiply')
  }

  /* ---------- Navegación ---------- */

  next = () => this.view?.next()
  prev = () => this.view?.prev()

  async goTo(target: string | number) {
    await this.view?.goTo(target)
  }

  /** ¿Se está viendo la última página del libro? `undefined` si el renderizador no lo sabe (diseño fijo). */
  get atEnd(): boolean | undefined {
    const r = this.view?.renderer
    return r && 'atEnd' in r ? !!r.atEnd : undefined
  }

  async goToFraction(fraction: number) {
    const view = this.view
    if (!view) return
    try {
      await view.goToFraction(fraction)
    } catch {
      // Formatos sin progreso por secciones (p. ej. cómics): ir a la sección aproximada
      const n = view.book.sections.length
      await view.goTo(Math.min(n - 1, Math.round(fraction * (n - 1))))
    }
  }

  deselect() {
    try {
      this.view?.deselect()
    } catch {
      /* sin secciones cargadas */
    }
  }

  handleKey = (e: KeyboardEvent) => {
    this.#events.activity()
    if (this.#events.shortcut(e)) return
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const view = this.view
    if (!view) return
    const scrolled = this.#flow === 'scrolled'
    const act = (fn: () => unknown) => {
      e.preventDefault()
      void fn()
    }
    switch (e.key) {
      case 'ArrowLeft':
        return act(() => view.goLeft())
      case 'ArrowRight':
        return act(() => view.goRight())
      case 'ArrowUp':
        return act(() => view.prev(scrolled ? 80 : undefined))
      case 'ArrowDown':
        return act(() => view.next(scrolled ? 80 : undefined))
      case 'PageUp':
        return act(() => view.prev())
      case 'PageDown':
        return act(() => view.next())
      case ' ':
        return act(() => (e.shiftKey ? view.prev() : view.next()))
    }
  }

  #onWheel = (e: WheelEvent) => {
    this.#events.activity()
    if (this.#flow !== 'paginated' || !this.view) return
    e.preventDefault()
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
    if (Math.abs(delta) < 2) return
    // Un gesto (incluida la inercia del touchpad) pasa una sola página
    const t = performance.now()
    const newGesture = t - this.#lastWheelEvent > 200
    this.#lastWheelEvent = t
    if (!newGesture && t - this.#lastWheelTurn < 700) return
    this.#lastWheelTurn = t
    void (delta > 0 ? this.view.next() : this.view.prev())
  }

  /* ---------- Eventos dentro de cada sección (iframe) ---------- */

  #onLoad({ doc, index }: { doc: Document; index: number }) {
    doc.addEventListener('keydown', this.handleKey)
    doc.addEventListener('wheel', this.#onWheel, { passive: false })
    doc.addEventListener('mousemove', (e) => {
      const r = outerRect(doc, new DOMRect(e.clientX, e.clientY, 0, 0))
      this.#events.pointerMove(r.x, r.y)
    })
    doc.addEventListener('pointerup', () => setTimeout(() => this.#checkSelection(doc, index), 0))
    doc.addEventListener('selectionchange', () => {
      if (doc.getSelection()?.isCollapsed) this.#events.selection(null)
    })
    doc.addEventListener('click', (e) => this.#onClick(e, doc))
  }

  #checkSelection(doc: Document, index: number) {
    const sel = doc.getSelection()
    if (!sel || sel.isCollapsed || !sel.rangeCount) return
    const range = sel.getRangeAt(0)
    // Como Apple Books: la selección abarca palabras completas
    if (snapToWords(range, doc.documentElement.lang)) {
      sel.removeAllRanges()
      sel.addRange(range)
    }
    const text = sel.toString().replace(/\s+/g, ' ').trim()
    if (!text || !this.view) return
    this.#events.selection({
      index,
      range: range.cloneRange(),
      text,
      cfi: this.view.getCFI(index, range),
      rect: outerRect(doc, range.getBoundingClientRect()),
    })
  }

  #onClick(e: MouseEvent, doc: Document) {
    // Los enlaces ya los gestiona foliate-js (hacen preventDefault)
    if (e.defaultPrevented || e.button !== 0) return
    if (this.closeFootnote()) return
    if (!doc.getSelection()?.isCollapsed) return
    const x = outerRect(doc, new DOMRect(e.clientX, e.clientY, 0, 0)).x
    // El clic sobre un subrayado se notifica después de este listener: esperar un tick
    setTimeout(() => {
      if (this.#annotationClicked) {
        this.#annotationClicked = false
        return
      }
      const view = this.view
      if (!view) return
      const host = view.getBoundingClientRect()
      const rel = (x - host.left) / host.width
      if (this.#flow === 'paginated' && rel < 0.22) void view.goLeft()
      else if (this.#flow === 'paginated' && rel > 0.78) void view.goRight()
      else this.#events.centerTap()
    }, 0)
  }

  /* ---------- Anotaciones ---------- */

  setAnnotations(list: Annotation[]) {
    for (const cfi of this.#annotations.keys()) void this.view?.deleteAnnotation({ value: cfi }).catch(() => {})
    this.#annotations.clear()
    for (const a of list) if (a.kind === 'highlight') this.#annotations.set(a.cfi, a)
    for (const { index } of this.view?.renderer?.getContents() ?? []) this.#drawSection(index)
  }

  upsertAnnotation(a: Annotation) {
    if (a.kind !== 'highlight') return
    this.#annotations.set(a.cfi, a)
    void this.view?.addAnnotation({ value: a.cfi }).catch(() => {})
  }

  removeAnnotation(a: Annotation) {
    this.#annotations.delete(a.cfi)
    void this.view?.deleteAnnotation({ value: a.cfi }).catch(() => {})
  }

  #indexOf(cfi: string): number {
    let index = this.#sectionIndex.get(cfi)
    if (index === undefined) {
      try {
        index = this.view?.resolveCFI(cfi).index ?? -1
      } catch {
        index = -1
      }
      this.#sectionIndex.set(cfi, index)
    }
    return index
  }

  #drawSection(index: number) {
    for (const cfi of this.#annotations.keys())
      if (this.#indexOf(cfi) === index) void this.view?.addAnnotation({ value: cfi }).catch(() => {})
  }

  #onDrawAnnotation({ draw, annotation }: { draw: (fn: unknown, opts: object) => void; annotation: { value: string } }) {
    const a = this.#annotations.get(annotation.value)
    if (!a || !this.#overlayer) return
    const color = HIGHLIGHT_COLORS[a.color ?? 'yellow'].hex
    if (a.style === 'underline') draw(this.#overlayer.underline, { color, width: 2 })
    else draw(this.#overlayer.highlight, { color })
  }

  #onShowAnnotation({ value, range }: { value: string; range: Range }) {
    const a = this.#annotations.get(value)
    if (!a) return
    this.#annotationClicked = true
    const doc = range.startContainer.ownerDocument
    const rect = doc ? outerRect(doc, range.getBoundingClientRect()) : range.getBoundingClientRect()
    this.#events.annotationClick({ annotation: a, rect })
  }

  /** Marcador cuya posición cae dentro de la página visible. */
  findBookmarkAt(bookmarks: Annotation[], locationCfi: string): Annotation | undefined {
    try {
      const start = collapse(locationCfi)
      const end = collapse(locationCfi, true)
      return bookmarks.find((b) => {
        const p = collapse(b.cfi)
        return compare(p, start) >= 0 && compare(p, end) <= 0
      })
    } catch {
      return bookmarks.find((b) => b.cfi === locationCfi)
    }
  }

  /* ---------- Búsqueda ---------- */

  async search(
    query: string,
    token: { cancelled: boolean },
    onGroup: (g: SearchGroup) => void,
    onProgress: (p: number) => void,
  ) {
    const view = this.view
    if (!view) return
    const iter: AsyncGenerator<SearchResult> = view.search({
      query,
      matchDiacritics: false,
      draw: this.#overlayer?.outline,
      drawOptions: { color: SEARCH_COLOR, width: 2, radius: 4 },
    })
    for await (const r of iter) {
      if (token.cancelled || r === 'done') break
      if ('progress' in r) onProgress(r.progress)
      else if ('subitems' in r) onGroup(r)
    }
  }

  clearSearch() {
    try {
      this.view?.clearSearch()
    } catch {
      /* nada que limpiar */
    }
  }

  destroy() {
    this.#destroyed = true
    this.closeFootnote()
    const view = this.view
    this.view = null
    if (!view) return
    try {
      view.close()
    } catch {
      /* el renderer puede no haberse creado todavía */
    }
    try {
      view.book?.destroy?.()
    } catch {
      /* ignore */
    }
    view.remove()
  }
}

import { getCurrentWindow } from '@tauri-apps/api/window'
import { openUrl } from '@tauri-apps/plugin-opener'
import type { RelocateDetail, TocItem } from 'foliate-js/view.js'
import { CircleCheck, LoaderCircle, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { promptDialog } from '../app/dialogs'
import { WindowControls } from '../app/WindowControls'
import { deleteAnnotation, insertAnnotation, listAnnotations, updateAnnotation } from '../db/annotations'
import { markOpened, updateProgress } from '../db/books'
import type { Annotation, HighlightColor, HighlightStyle } from '../db/types'
import { DictionaryPopover } from '../dictionary/DictionaryPopover'
import { isLookupTerm } from '../dictionary/wiktionary'
import { getT, useT } from '../i18n'
import { loadBookFile } from '../lib/bookFile'
import { errorMessage } from '../lib/format'
import { useAppDark } from '../lib/appTheme'
import { useLibrary } from '../stores/library'
import { FONT_SIZE_MAX, FONT_SIZE_MIN, useSettings } from '../stores/settings'
import { toast } from '../stores/toasts'
import { AnnotationsPanel } from './AnnotationsPanel'
import { ReaderController, type AnnotationClick, type ControllerEvents, type SelectionInfo } from './controller'
import { ProgressFooter, ReaderTopBar, type Panel } from './ReaderChrome'
import { SearchPanel } from './SearchPanel'
import { SelectionMenu } from './SelectionMenu'
import { resolveTheme } from './themes'
import { TocPanel } from './TocPanel'
import { useReadingSession } from './useReadingSession'
import { useDiscordActivity } from '../lib/discord'

const EDGE_PX = 64 // mover el ratón cerca del borde superior/inferior muestra las barras
const PANEL_DOCK_WIDTH = 372 // ancho del panel lateral (360) + separación

export function ReaderView() {
  const { bookId } = useParams()
  const book = useLibrary((s) => s.books.find((b) => b.id === bookId))
  // The notes screen opens the book at a given position instead of where the reader left off
  const startCfi = (useLocation().state as { cfi?: string } | null)?.cfi ?? null
  if (!book) return <Navigate to="/" replace />
  return <Reader key={book.id} bookId={book.id} startCfi={startCfi} />
}

function Reader({ bookId, startCfi }: { bookId: string; startCfi: string | null }) {
  const navigate = useNavigate()
  const book = useLibrary((s) => s.books.find((b) => b.id === bookId))!
  const patchBook = useLibrary((s) => s.patchBook)
  const setBookStatus = useLibrary((s) => s.setStatus)
  const settings = useSettings((s) => s.reader)
  const setReader = useSettings((s) => s.setReader)
  const theme = resolveTheme(settings.theme, useAppDark())
  const t = useT()

  const hostRef = useRef<HTMLDivElement>(null)
  const ctrlRef = useRef<ReaderController | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [location, setLocation] = useState<RelocateDetail | null>(null)
  const [toc, setToc] = useState<TocItem[]>([])
  const [fixedLayout, setFixedLayout] = useState(false)
  const [panel, setPanel] = useState<Panel>(null)
  const [searchSeed, setSearchSeed] = useState('')
  const [selection, setSelection] = useState<SelectionInfo | null>(null)
  const [activeAnnotation, setActiveAnnotation] = useState<AnnotationClick | null>(null)
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [lookup, setLookup] = useState<{ text: string; rect: DOMRect } | null>(null)
  const [finishedPrompt, setFinishedPrompt] = useState(false)
  const [atEnd, setAtEnd] = useState(false)
  const [chrome, setChrome] = useState(true)
  const [appearanceOpen, setAppearanceOpen] = useState(false)
  const [openedAt] = useState(() => Date.now())

  // Discord: título, autor y porcentaje (en puntos enteros, para no cambiarlo en cada página)
  const shownFraction = atEnd ? 1 : Math.floor((location?.fraction ?? book.progress ?? 0) * 100) / 100
  useDiscordActivity({
    kind: 'reading',
    title: book.title,
    author: book.author,
    fraction: shownFraction,
    chapter: location?.tocItem?.label ?? null,
    since: openedAt,
  })
  const lastColor = useSettings((s) => s.highlightColor)
  const setLastColor = (c: HighlightColor) => useSettings.getState().set('highlightColor', c)

  // Estado más reciente para los manejadores de eventos del controlador (que se crean una vez)
  const latest = useRef({ book, panel, selection, activeAnnotation, lookup, annotations, location, settings, pinned: false })
  latest.current = {
    book,
    panel,
    selection,
    activeAnnotation,
    lookup,
    annotations,
    location,
    settings,
    pinned: panel !== null || appearanceOpen,
  }

  const { touch } = useReadingSession(bookId, () => latest.current.location?.fraction ?? null)

  /* ---------- Barras (se ocultan solas mientras se lee) ---------- */
  const hoverChrome = useRef(false)
  const chromeRef = useRef(chrome)
  chromeRef.current = chrome
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const canHide = () => !hoverChrome.current && !latest.current.pinned
  const showChrome = useCallback(() => {
    setChrome(true)
    clearTimeout(hideTimer.current)
    hideTimer.current = setTimeout(() => canHide() && setChrome(false), 2500)
  }, [])
  const hideChrome = useCallback(() => {
    if (canHide()) setChrome(false)
  }, [])
  const onChromeHover = useCallback(
    (hover: boolean) => {
      hoverChrome.current = hover
      if (hover) setChrome(true)
      else showChrome()
    },
    [showChrome],
  )
  useEffect(() => {
    if (panel === null && !appearanceOpen) showChrome()
    else setChrome(true)
  }, [panel, appearanceOpen, showChrome])

  /* ---------- Guardado del progreso ---------- */
  const pendingSave = useRef<{ fraction: number; cfi: string } | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const flushSave = useCallback(() => {
    clearTimeout(saveTimer.current)
    const p = pendingSave.current
    if (!p) return
    pendingSave.current = null
    void updateProgress(bookId, p.fraction, p.cfi)
    patchBook(bookId, { progress: p.fraction, location_cfi: p.cfi, last_opened_at: Date.now() })
  }, [bookId, patchBook])

  /* ---------- Anotaciones ---------- */
  const replaceAnnotation = (a: Annotation) => setAnnotations((prev) => prev.map((x) => (x.id === a.id ? a : x)))

  const updateHighlight = async (a: Annotation, patch: Partial<Pick<Annotation, 'color' | 'style' | 'note'>>) => {
    const next = await updateAnnotation(a, patch)
    replaceAnnotation(next)
    ctrlRef.current?.upsertAnnotation(next)
    setActiveAnnotation((cur) => (cur ? { ...cur, annotation: next } : cur))
    return next
  }

  const removeAnnotation = async (a: Annotation) => {
    await deleteAnnotation(a.id)
    setAnnotations((prev) => prev.filter((x) => x.id !== a.id))
    ctrlRef.current?.removeAnnotation(a)
  }

  const askNote = (initial: string | null) => {
    const t = getT()
    return promptDialog({
      title: initial ? t.common.editNote : t.common.addNote,
      multiline: true,
      initial: initial ?? '',
      placeholder: t.reader.notePlaceholder,
      confirmLabel: t.common.save,
    })
  }

  const createHighlight = async (color: HighlightColor, style: HighlightStyle = 'highlight', withNote = false) => {
    const sel = latest.current.selection
    const ctrl = ctrlRef.current
    if (!sel || !ctrl) return
    setLastColor(color)
    ctrl.deselect()
    setSelection(null)
    const existing = latest.current.annotations.find((a) => a.kind === 'highlight' && a.cfi === sel.cfi)
    if (existing) {
      await updateHighlight(existing, { color, style })
      return
    }
    let note: string | null = null
    if (withNote) {
      const text = await askNote(null)
      if (text === null) return
      note = text.trim() || null
    }
    const a = await insertAnnotation({
      book_id: bookId,
      kind: 'highlight',
      cfi: sel.cfi,
      color,
      style,
      text: sel.text,
      note,
      chapter: latest.current.location?.tocItem?.label ?? null,
    })
    setAnnotations((prev) => [...prev, a])
    ctrl.upsertAnnotation(a)
  }

  const editNote = async (a: Annotation) => {
    setActiveAnnotation(null)
    const text = await askNote(a.note)
    if (text !== null) await updateHighlight(a, { note: text.trim() || null })
  }

  const bookmarks = useMemo(() => annotations.filter((a) => a.kind === 'bookmark'), [annotations])
  const currentBookmark = useMemo(
    () => (location && ctrlRef.current ? ctrlRef.current.findBookmarkAt(bookmarks, location.cfi) : undefined),
    [location, bookmarks],
  )

  const toggleBookmark = async () => {
    const loc = latest.current.location
    const ctrl = ctrlRef.current
    if (!loc || !ctrl) return
    const existing = ctrl.findBookmarkAt(
      latest.current.annotations.filter((a) => a.kind === 'bookmark'),
      loc.cfi,
    )
    if (existing) {
      await removeAnnotation(existing)
      toast(getT().reader.bookmarkRemoved)
      return
    }
    const text = loc.range?.toString().replace(/\s+/g, ' ').trim().slice(0, 160) || null
    const a = await insertAnnotation({
      book_id: bookId,
      kind: 'bookmark',
      cfi: loc.cfi,
      color: null,
      style: null,
      text,
      note: null,
      chapter: loc.tocItem?.label ?? null,
    })
    setAnnotations((prev) => [...prev, a])
    toast(getT().reader.bookmarkAdded, 'success')
  }

  const copyText = (text: string | null) => {
    if (!text) return
    void navigator.clipboard.writeText(text).then(() => toast(getT().reader.textCopied))
  }

  const toggleFullscreen = async () => {
    const win = getCurrentWindow()
    await win.setFullscreen(!(await win.isFullscreen()))
  }

  const goBack = () => {
    flushSave()
    navigate('/')
  }

  /* ---------- Atajos de teclado ---------- */
  const shortcut = (e: KeyboardEvent): boolean => {
    const key = e.key.toLowerCase()
    const ctrl = ctrlRef.current
    if (e.ctrlKey && key === 'f') {
      e.preventDefault()
      setSearchSeed(latest.current.selection?.text ?? '')
      setPanel('search')
      return true
    }
    if (e.ctrlKey && key === 'd') {
      e.preventDefault()
      void toggleBookmark()
      return true
    }
    if (e.ctrlKey && (key === '+' || key === '=' || key === '-')) {
      e.preventDefault()
      const size = latest.current.settings.fontSize + (key === '-' ? -1 : 1)
      setReader({ fontSize: Math.max(FONT_SIZE_MIN, Math.min(FONT_SIZE_MAX, size)) })
      return true
    }
    if (e.key === 'F11') {
      e.preventDefault()
      void toggleFullscreen()
      return true
    }
    if (e.key === 'Escape') {
      if (ctrl?.closeFootnote()) return true
      if (latest.current.lookup) setLookup(null)
      else if (latest.current.selection) {
        ctrl?.deselect()
        setSelection(null)
      } else if (latest.current.activeAnnotation) setActiveAnnotation(null)
      else if (latest.current.panel) setPanel(null)
      else void getCurrentWindow().setFullscreen(false)
      return true
    }
    return false
  }
  const shortcutRef = useRef(shortcut)
  shortcutRef.current = shortcut

  /* ---------- Eventos del controlador ---------- */
  const events = useMemo<ControllerEvents>(
    () => ({
      relocate(detail) {
        setLocation(detail)
        setSelection(null)
        setActiveAnnotation(null)
        setLookup(null)
        ctrlRef.current?.closeFootnote()
        touch()
        hideChrome()
        // La fracción es la del inicio de la página: en libros cortos la última página no llega a 1
        const end = ctrlRef.current?.atEnd ?? (detail.fraction ?? 0) >= 0.995
        setAtEnd(end)
        pendingSave.current = { fraction: end ? 1 : (detail.fraction ?? 0), cfi: detail.cfi }
        clearTimeout(saveTimer.current)
        saveTimer.current = setTimeout(flushSave, 800)
        const b = latest.current.book
        if (end && b.status !== 'finished') setFinishedPrompt(true)
      },
      selection(sel) {
        setSelection(sel)
        if (!sel) return
        setActiveAnnotation(null)
        setLookup(null)
      },
      annotationClick(info) {
        setSelection(null)
        setLookup(null)
        setActiveAnnotation(info)
      },
      pointerMove(_x, y) {
        touch()
        if (y < EDGE_PX || y > window.innerHeight - EDGE_PX) showChrome()
      },
      activity: touch,
      centerTap() {
        setActiveAnnotation(null)
        if (latest.current.lookup) {
          setLookup(null)
          return
        }
        if (!chromeRef.current) showChrome()
        else if (canHide()) setChrome(false)
      },
      shortcut: (e) => shortcutRef.current(e),
      externalLink: (href) => void openUrl(href).catch((e) => toast(getT().reader.linkFailed(errorMessage(e)), 'error')),
    }),
    [flushSave, hideChrome, showChrome, touch],
  )

  /* ---------- Abrir el libro ---------- */
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    const ctrl = new ReaderController(host, events)
    ctrlRef.current = ctrl
    const b = latest.current.book

    ;(async () => {
      try {
        const [file, anns] = await Promise.all([loadBookFile(b.file_path, b.format), listAnnotations(b.id)])
        if (cancelled) return
        await ctrl.open(file)
        if (cancelled || !ctrl.view) return
        ctrl.applySettings(latest.current.settings, theme)
        ctrl.setAnnotations(anns)
        setAnnotations(anns)
        setToc(ctrl.book?.toc ?? [])
        setFixedLayout(ctrl.view.isFixedLayout)
        await ctrl.init(startCfi ?? b.location_cfi)
        if (cancelled) return
        setPhase('ready')
        showChrome()
        const at = Date.now()
        await markOpened(b.id, at)
        patchBook(b.id, { last_opened_at: at, status: b.status === 'none' || b.status === 'want' ? 'reading' : b.status })
      } catch (e) {
        console.error(e)
        if (!cancelled) {
          setError(errorMessage(e))
          setPhase('error')
        }
      }
    })()

    return () => {
      cancelled = true
      flushSave()
      ctrl.destroy()
      if (ctrlRef.current === ctrl) ctrlRef.current = null
    }
    // El libro se abre una vez por montaje (el componente tiene key = id del libro)
  }, [])

  // Aplicar cambios de apariencia en caliente
  useEffect(() => {
    ctrlRef.current?.applySettings(settings, theme)
  }, [settings, theme])

  // Teclas cuando el foco está fuera del libro (barras, fondo de la ventana)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"], [role="dialog"], [role="menu"]')) return
      ctrlRef.current?.handleKey(e)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const paginated = settings.flow === 'paginated' && !fixedLayout
  const sel = selection
  const active = activeAnnotation
  // Los paneles de búsqueda y notas se usan mientras se lee: el texto se aparta en vez de quedar tapado
  const docked = panel === 'search' || panel === 'notes'

  return (
    <div className="reader relative h-full overflow-hidden" style={
        {
          '--r-bg': theme.bg,
          '--r-fg': theme.fg,
          // el acento sigue al tema del libro, no al del sistema
          '--accent-text': theme.accent,
          '--accent': theme.dark ? '#8b5cf6' : '#7c3aed',
          colorScheme: theme.dark ? 'dark' : 'light',
        } as CSSProperties
      }>
      <div ref={hostRef} className="absolute inset-y-0 left-0" style={{ right: docked ? PANEL_DOCK_WIDTH : 0 }} />

      {phase === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center">
          <LoaderCircle className="animate-spin text-(--r-faint)" size={28} />
        </div>
      )}
      {phase === 'error' && (
        <div className="absolute inset-0 z-30 flex flex-col">
          <div data-tauri-drag-region className="flex h-12 items-center justify-between pl-2">
            <button className="r-btn w-auto px-3 text-[13px]" onClick={goBack}>
              ← {t.common.library}
            </button>
            <WindowControls className="h-full" />
          </div>
          <div className="m-auto max-w-md p-8 text-center">
            <h2 className="mb-2 text-[17px] font-semibold">{t.reader.openFailed(book.title)}</h2>
            <p className="text-[13px] text-(--r-muted)">{error}</p>
          </div>
        </div>
      )}

      {phase !== 'error' && (
        <>
          <ReaderTopBar
            visible={chrome}
            faint={paginated && phase === 'ready'}
            title={book.title}
            chapter={location?.tocItem?.label}
            panel={panel}
            onPanel={(p) => {
              if (p === 'search') setSearchSeed('')
              setPanel(p)
            }}
            bookmarked={!!currentBookmark}
            onToggleBookmark={() => void toggleBookmark()}
            appearanceOpen={appearanceOpen}
            onAppearanceOpen={setAppearanceOpen}
            fixedLayout={fixedLayout}
            onBack={goBack}
            onHover={onChromeHover}
          />
          <ProgressFooter
            visible={chrome && phase === 'ready'}
            faint={paginated && phase === 'ready'}
            location={location}
            atEnd={atEnd}
            onSeek={(f) => void ctrlRef.current?.goToFraction(f)}
            onHover={onChromeHover}
          />
        </>
      )}

      {panel === 'toc' && (
        <TocPanel
          toc={toc}
          currentHref={location?.tocItem?.href}
          title={book.title}
          author={book.author}
          onClose={() => setPanel(null)}
          onSelect={(href) => {
            setPanel(null)
            void ctrlRef.current?.goTo(href)
          }}
        />
      )}
      {panel === 'search' && <SearchPanel controller={ctrlRef.current} initialQuery={searchSeed} onClose={() => setPanel(null)} />}
      {panel === 'notes' && (
        <AnnotationsPanel
          book={book}
          annotations={annotations}
          onClose={() => setPanel(null)}
          onGo={(a) => void ctrlRef.current?.goTo(a.cfi)}
          onEditNote={(a) => void editNote(a)}
          onDelete={(a) => void removeAnnotation(a)}
        />
      )}

      {sel && (
        <SelectionMenu
          rect={sel.rect}
          onColor={(c) => void createHighlight(c)}
          onToggleUnderline={() => void createHighlight(lastColor, 'underline')}
          onNote={() => void createHighlight(lastColor, 'highlight', true)}
          onCopy={() => {
            copyText(sel.text)
            ctrlRef.current?.deselect()
            setSelection(null)
          }}
          onLookUp={
            isLookupTerm(sel.text)
              ? () => {
                  setLookup({ text: sel.text, rect: sel.rect })
                  ctrlRef.current?.deselect()
                  setSelection(null)
                }
              : undefined
          }
          onSearch={() => {
            setSearchSeed(sel.text.slice(0, 80))
            setSelection(null)
            setPanel(null)
            requestAnimationFrame(() => setPanel('search'))
          }}
        />
      )}
      {active && (
        <SelectionMenu
          rect={active.rect}
          color={active.annotation.color}
          style={active.annotation.style}
          hasNote={!!active.annotation.note}
          onColor={(c) => {
            setLastColor(c)
            void updateHighlight(active.annotation, { color: c })
          }}
          onToggleUnderline={() =>
            void updateHighlight(active.annotation, {
              style: active.annotation.style === 'underline' ? 'highlight' : 'underline',
            })
          }
          onNote={() => void editNote(active.annotation)}
          onCopy={() => {
            copyText(active.annotation.text)
            setActiveAnnotation(null)
          }}
          onDelete={() => {
            setActiveAnnotation(null)
            void removeAnnotation(active.annotation)
          }}
        />
      )}

      {lookup && (
        <DictionaryPopover text={lookup.text} rect={lookup.rect} language={book.language} onClose={() => setLookup(null)} />
      )}

      {finishedPrompt && book.status !== 'finished' && (
        <div
          className="absolute bottom-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-(--r-line) bg-(--r-panel) py-2.5 pr-2.5 pl-4 shadow-pop"
          style={{ animation: 'pop-in 160ms ease-out' }}
        >
          <CircleCheck size={18} className="text-accent-text" />
          <span className="text-[13px]">{t.reader.reachedEnd}</span>
          <button
            className="btn-accent h-7"
            onClick={() => {
              void setBookStatus(bookId, 'finished')
              setFinishedPrompt(false)
              toast(t.reader.congrats(book.title), 'success')
            }}
          >
            {t.bookMenu.markFinished}
          </button>
          <button className="r-btn size-7" aria-label={t.common.close} onClick={() => setFinishedPrompt(false)}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

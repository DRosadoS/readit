import type { RelocateDetail } from 'foliate-js/view.js'
import { Bookmark, ChevronLeft, List, NotebookPen, Search } from 'lucide-react'
import { Slider } from 'radix-ui'
import { useEffect, useState } from 'react'
import { WindowControls } from '../app/WindowControls'
import { useT } from '../i18n'
import { formatMinutes, formatPercent } from '../lib/format'
import { AppearancePopover } from './AppearancePopover'

export type Panel = 'toc' | 'search' | 'notes' | null

const fade = (visible: boolean) =>
  `transition-opacity duration-200 ${visible ? 'opacity-100' : 'pointer-events-none opacity-0'}`

export function ReaderTopBar({
  visible,
  faint,
  title,
  chapter,
  panel,
  onPanel,
  bookmarked,
  onToggleBookmark,
  appearanceOpen,
  onAppearanceOpen,
  fixedLayout,
  onBack,
  onHover,
}: {
  visible: boolean
  faint: boolean
  title: string
  chapter: string | undefined
  panel: Panel
  onPanel(p: Panel): void
  bookmarked: boolean
  onToggleBookmark(): void
  appearanceOpen: boolean
  onAppearanceOpen(open: boolean): void
  fixedLayout: boolean
  onBack(): void
  onHover(hover: boolean): void
}) {
  const toggle = (p: Exclude<Panel, null>) => onPanel(panel === p ? null : p)
  const t = useT()
  return (
    <>
      {/* Título del capítulo, tenue, en el margen superior mientras se lee */}
      {faint && (
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 z-10 flex h-12 items-center justify-center px-48 ${fade(!visible)}`}
        >
          <span className="truncate text-[12px] text-(--r-faint)">{chapter || title}</span>
        </div>
      )}
      <header
        data-tauri-drag-region
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        className={`absolute inset-x-0 top-0 z-20 flex h-12 items-center gap-1 border-b border-(--r-line) bg-(--r-bar) pl-2 backdrop-blur-xl ${fade(visible)}`}
      >
        <button className="r-btn w-auto gap-1 pr-2.5 pl-1.5 text-[13px]" onClick={onBack} title={t.reader.backToLibrary}>
          <ChevronLeft size={18} /> {t.common.library}
        </button>
        <button className="r-btn" data-active={panel === 'toc'} onClick={() => toggle('toc')} title={t.reader.toc} aria-label={t.reader.toc}>
          <List size={18} />
        </button>
        <button
          className="r-btn"
          data-active={panel === 'notes'}
          onClick={() => toggle('notes')}
          title={t.reader.notesAndBookmarks}
          aria-label={t.reader.notesAndBookmarks}
        >
          <NotebookPen size={17} />
        </button>

        <div data-tauri-drag-region className="flex min-w-0 flex-1 justify-center px-4">
          <span data-tauri-drag-region className="truncate text-[13px] font-medium">
            {title}
          </span>
        </div>

        <button
          className="r-btn"
          data-active={panel === 'search'}
          onClick={() => toggle('search')}
          title={t.reader.searchShortcut}
          aria-label={t.reader.search}
        >
          <Search size={17} />
        </button>
        <AppearancePopover open={appearanceOpen} onOpenChange={onAppearanceOpen} fixedLayout={fixedLayout} />
        <button
          className="r-btn"
          onClick={onToggleBookmark}
          title={bookmarked ? t.reader.removeBookmark : t.reader.addBookmark}
          aria-label={t.reader.bookmark}
        >
          <Bookmark size={17} className={bookmarked ? 'text-accent-text' : ''} fill={bookmarked ? 'currentColor' : 'none'} />
        </button>
        <div className="ml-1 h-full border-l border-(--r-line)">
          <WindowControls className="h-full" />
        </div>
      </header>
    </>
  )
}

export function ProgressFooter({
  visible,
  faint,
  location,
  atEnd,
  onSeek,
  onHover,
}: {
  visible: boolean
  faint: boolean
  location: RelocateDetail | null
  atEnd: boolean
  onSeek(fraction: number): void
  onHover(hover: boolean): void
}) {
  const fraction = location?.fraction ?? 0
  const [dragging, setDragging] = useState<number | null>(null)
  const t = useT()
  useEffect(() => setDragging(null), [location])

  const left = location?.time?.section
  const timeText =
    left === undefined
      ? ''
      : atEnd
        ? t.reader.endOfBook
        : left < 1
          ? t.reader.lastStretch
          : t.reader.chapterLeft(formatMinutes(left))
  const page = location?.pageItem?.label ? t.reader.page(location.pageItem.label) : null
  const shown = dragging ?? (atEnd ? 1 : fraction)

  return (
    <>
      {faint && (
        <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 flex h-12 items-center justify-center gap-2 ${fade(!visible)}`}>
          <span className="text-[12px] text-(--r-faint) tabular-nums">
            {[page, timeText, location ? formatPercent(fraction) : null].filter(Boolean).join(' · ')}
          </span>
        </div>
      )}
      <footer
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        className={`absolute inset-x-0 bottom-0 z-20 flex h-12 items-center gap-4 border-t border-(--r-line) bg-(--r-bar) px-5 backdrop-blur-xl ${fade(visible)}`}
      >
        <span className="w-[28%] truncate text-[12px] text-(--r-muted)">{location?.tocItem?.label ?? ''}</span>
        <Slider.Root
          className="relative flex h-5 flex-1 touch-none items-center select-none"
          min={0}
          max={1000}
          step={1}
          value={[Math.round(shown * 1000)]}
          onValueChange={([v]) => setDragging(v / 1000)}
          onValueCommit={([v]) => onSeek(v / 1000)}
          aria-label={t.reader.position}
        >
          <Slider.Track className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-(--r-line)">
            <Slider.Range className="absolute h-full bg-accent" style={{ backgroundImage: 'var(--gradient-primary)' }} />
          </Slider.Track>
          <Slider.Thumb className="block size-3.5 rounded-full border-2 border-accent bg-(--r-bg) shadow outline-none focus-visible:ring-2 focus-visible:ring-accent" />
        </Slider.Root>
        <span className="w-[28%] truncate text-right text-[12px] text-(--r-muted) tabular-nums">
          {dragging !== null ? formatPercent(dragging) : [timeText, formatPercent(fraction)].filter(Boolean).join(' · ')}
        </span>
      </footer>
    </>
  )
}

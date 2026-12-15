import { invoke } from '@tauri-apps/api/core'
import { Bookmark, Check, ChevronDown, Copy, Download, MessageSquareText, Search, StickyNote, Trash2, X } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { confirmDialog, promptDialog } from '../app/dialogs'
import { deleteAnnotation, listAllAnnotations, updateAnnotation } from '../db/annotations'
import type { Annotation, HighlightColor } from '../db/types'
import { getT, useT } from '../i18n'
import { BookCover } from '../library/BookCover'
import { errorMessage, formatShortDate } from '../lib/format'
import { HIGHLIGHT_COLORS } from '../reader/themes'
import { useLibrary } from '../stores/library'
import { toast } from '../stores/toasts'
import { countNotes, filterNotes, groupByBook, isFiltering, NO_FILTER, notesToMarkdown, type NoteFilter, type NoteKind } from './notes'

const KINDS: NoteKind[] = ['all', 'highlight', 'note', 'bookmark']
const COLORS = Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]

/** Every highlight, note and bookmark of the whole library, searchable and grouped by book. */
export function NotesView() {
  const t = useT()
  const navigate = useNavigate()
  const books = useLibrary((s) => s.books)
  const [annotations, setAnnotations] = useState<Annotation[] | null>(null)
  const [filter, setFilter] = useState<NoteFilter>(NO_FILTER)

  useEffect(() => {
    void listAllAnnotations()
      .then(setAnnotations)
      .catch((e) => {
        console.error(e)
        toast(errorMessage(e), 'error')
        setAnnotations([])
      })
  }, [])

  const patch = (p: Partial<NoteFilter>) => setFilter((f) => ({ ...f, ...p }))

  const visible = useMemo(() => filterNotes(annotations ?? [], filter), [annotations, filter])
  const groups = useMemo(() => groupByBook(visible, books), [visible, books])
  const total = useMemo(() => countNotes(annotations ?? []), [annotations])
  const booksWithNotes = useMemo(() => groupByBook(annotations ?? [], books).map((g) => g.book), [annotations, books])
  const selectedBook = booksWithNotes.find((b) => b.id === filter.bookId)

  const open = (a: Annotation) => navigate(`/read/${a.book_id}`, { state: { cfi: a.cfi } })

  const copy = async (a: Annotation) => {
    try {
      await navigator.clipboard.writeText(a.text ?? '')
      toast(t.notes.copied, 'success')
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  const editNote = async (a: Annotation) => {
    const note = await promptDialog({
      title: a.note ? t.common.editNote : t.common.addNote,
      multiline: true,
      initial: a.note ?? '',
      placeholder: t.reader.notePlaceholder,
      confirmLabel: t.common.save,
    })
    if (note === null) return
    const updated = await updateAnnotation(a, { note: note.trim() || null })
    setAnnotations((all) => all?.map((x) => (x.id === a.id ? updated : x)) ?? null)
  }

  const remove = async (a: Annotation) => {
    const ok = await confirmDialog({
      title: a.kind === 'highlight' ? t.notes.deleteHighlight : t.notes.deleteBookmark,
      message: t.notes.deleteMessage,
      confirmLabel: t.common.delete,
      danger: true,
    })
    if (!ok) return
    await deleteAnnotation(a.id)
    setAnnotations((all) => all?.filter((x) => x.id !== a.id) ?? null)
  }

  const exportMarkdown = async () => {
    try {
      const path = await invoke<string | null>('export_text', {
        defaultName: getT().notes.fileName,
        contents: notesToMarkdown(groups),
      })
      if (path) toast(getT().annotations.exported, 'success')
    } catch (e) {
      toast(getT().annotations.exportFailed(errorMessage(e)), 'error')
    }
  }

  const empty = annotations !== null && annotations.length === 0

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex items-end justify-between gap-4 px-8 pt-7 pb-5">
        <div>
          <h1 className="font-display text-[28px] leading-tight font-semibold">{t.notes.title}</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {annotations && !empty ? t.notes.summary(total.highlights, total.notes, total.bookmarks) : t.notes.subtitle}
          </p>
        </div>
        <button className="btn shrink-0" disabled={!visible.length} onClick={() => void exportMarkdown()}>
          <Download size={14} /> {t.notes.export}
        </button>
      </div>

      {empty && (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-3 px-8 py-20 text-center">
          <StickyNote size={40} className="text-subtle" strokeWidth={1.5} />
          <p className="text-[15px] font-semibold">{t.notes.emptyTitle}</p>
          <p className="text-[13px] leading-relaxed text-muted">{t.notes.emptyHint}</p>
        </div>
      )}

      {annotations && !empty && (
        <>
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-surface/90 px-8 pb-3 backdrop-blur">
            <div className="relative w-[260px]">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-subtle" />
              <input
                className="input bg-elevated/70 pr-8 pl-8"
                placeholder={t.notes.searchPlaceholder}
                value={filter.query}
                onChange={(e) => patch({ query: e.target.value })}
                onKeyDown={(e) => e.key === 'Escape' && patch({ query: '' })}
              />
              {filter.query && (
                <button className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-muted hover:bg-hover" aria-label={t.common.clearSearch} onClick={() => patch({ query: '' })}>
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="segmented">
              {KINDS.map((k) => (
                <button key={k} data-active={filter.kind === k} className="px-3" onClick={() => patch({ kind: k })}>
                  {t.notes.kinds[k]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1" role="group" aria-label={t.notes.color}>
              {COLORS.map((c) => (
                <button
                  key={c}
                  title={t.highlight.colors[c]}
                  aria-label={t.highlight.colors[c]}
                  aria-pressed={filter.color === c}
                  onClick={() => patch({ color: filter.color === c ? null : c })}
                  className={`flex size-6 items-center justify-center rounded-full transition-shadow ${filter.color === c ? 'ring-2 ring-fg ring-offset-2 ring-offset-surface' : 'hover:ring-2 hover:ring-line-strong'}`}
                >
                  <span className="size-3.5 rounded-full" style={{ background: HIGHLIGHT_COLORS[c].hex }} />
                </button>
              ))}
            </div>

            <DropdownMenu.Root modal={false}>
              <DropdownMenu.Trigger asChild>
                <button className="btn max-w-[220px]">
                  <span className="truncate">{selectedBook?.title ?? t.notes.allBooks}</span>
                  <ChevronDown size={14} className="shrink-0 text-muted" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content className="menu max-h-[320px] max-w-[320px] overflow-y-auto" align="start">
                  <DropdownMenu.Item className="menu-item" onSelect={() => patch({ bookId: null })}>
                    <Check size={15} className={filter.bookId === null ? 'text-accent-text' : 'invisible'} />
                    {t.notes.allBooks}
                  </DropdownMenu.Item>
                  {booksWithNotes.map((b) => (
                    <DropdownMenu.Item key={b.id} className="menu-item" onSelect={() => patch({ bookId: b.id })}>
                      <Check size={15} className={filter.bookId === b.id ? 'text-accent-text' : 'invisible'} />
                      <span className="truncate">{b.title}</span>
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            {isFiltering(filter) && (
              <button className="btn border-transparent bg-transparent text-muted hover:text-fg" onClick={() => setFilter(NO_FILTER)}>
                {t.notes.clearFilters}
              </button>
            )}
          </div>

          <div className="space-y-6 px-8 pt-2 pb-10">
            {groups.length === 0 && <p className="py-16 text-center text-[13px] text-muted">{t.notes.noResults}</p>}
            {groups.map(({ book, items }) => (
              <section key={book.id}>
                <div className="mb-2 flex items-center gap-3">
                  <div className="flex h-[54px] w-9 shrink-0 items-end justify-center">
                    <BookCover book={book} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[14px] font-semibold">{book.title}</h2>
                    <p className="truncate text-[12px] text-muted">{book.author || t.common.unknownAuthor}</p>
                  </div>
                  <span className="text-[12px] text-subtle tabular-nums">{items.length}</span>
                </div>

                <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-elevated/70">
                  {items.map((a) => (
                    <div
                      key={a.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => open(a)}
                      onKeyDown={(e) => e.key === 'Enter' && open(a)}
                      className="group relative flex cursor-pointer gap-3 px-4 py-3 hover:bg-hover"
                    >
                      {a.kind === 'highlight' ? (
                        <span className="w-1 shrink-0 rounded-full" style={{ background: HIGHLIGHT_COLORS[a.color ?? 'yellow'].hex }} />
                      ) : (
                        <Bookmark size={15} className="mt-0.5 shrink-0 text-accent-text" fill="currentColor" />
                      )}
                      <div className="min-w-0 flex-1 pr-20">
                        {a.text && (
                          <p className={`line-clamp-5 text-[13.5px] leading-snug ${a.kind === 'highlight' ? 'font-serif' : 'text-muted'}`}>{a.text}</p>
                        )}
                        {a.note && <p className="mt-1.5 text-[12.5px] leading-snug whitespace-pre-line italic">{a.note}</p>}
                        <p className="mt-1 truncate text-[11px] text-subtle">
                          {a.chapter ? `${a.chapter} · ` : ''}
                          {formatShortDate(a.created_at)}
                        </p>
                      </div>
                      <div className="absolute top-2 right-2 hidden gap-0.5 rounded-md bg-hover group-hover:flex group-focus-within:flex">
                        {a.kind === 'highlight' && (
                          <>
                            <button className="icon-btn size-7" title={t.notes.copy} aria-label={t.notes.copy} onClick={(e) => { e.stopPropagation(); void copy(a) }}>
                              <Copy size={14} />
                            </button>
                            <button className="icon-btn size-7" title={a.note ? t.common.editNote : t.common.addNote} aria-label={a.note ? t.common.editNote : t.common.addNote} onClick={(e) => { e.stopPropagation(); void editNote(a) }}>
                              <MessageSquareText size={14} />
                            </button>
                          </>
                        )}
                        <button className="icon-btn size-7" title={t.common.delete} aria-label={t.common.delete} onClick={(e) => { e.stopPropagation(); void remove(a) }}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

import { invoke } from '@tauri-apps/api/core'
import { compare } from 'foliate-js/epubcfi.js'
import { Bookmark, Download, MessageSquareText, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Annotation } from '../db/types'
import { getT, useT } from '../i18n'
import { errorMessage, formatShortDate } from '../lib/format'
import { toast } from '../stores/toasts'
import { annotationsToMarkdown } from './annotationsExport'
import { SidePanel } from './SidePanel'
import { HIGHLIGHT_COLORS } from './themes'

const byPosition = (a: Annotation, b: Annotation) => {
  try {
    return compare(a.cfi, b.cfi)
  } catch {
    return a.created_at - b.created_at
  }
}

export function AnnotationsPanel({
  book,
  annotations,
  onGo,
  onEditNote,
  onDelete,
  onClose,
}: {
  book: { title: string; author: string }
  annotations: Annotation[]
  onGo(a: Annotation): void
  onEditNote(a: Annotation): void
  onDelete(a: Annotation): void
  onClose(): void
}) {
  const [tab, setTab] = useState<'highlight' | 'bookmark'>('highlight')
  const t = useT()
  const sorted = useMemo(() => [...annotations].sort(byPosition), [annotations])
  const visible = sorted.filter((a) => a.kind === tab)
  const counts = { highlight: 0, bookmark: 0 }
  for (const a of annotations) counts[a.kind]++

  const exportMarkdown = async () => {
    try {
      const path = await invoke<string | null>('export_text', {
        defaultName: getT().annotations.fileName(book.title.replace(/[\\/:*?"<>|]/g, '')),
        contents: annotationsToMarkdown(book, sorted),
      })
      if (path) toast(getT().annotations.exported, 'success')
    } catch (e) {
      toast(getT().annotations.exportFailed(errorMessage(e)), 'error')
    }
  }

  // Agrupar por capítulo manteniendo el orden del libro
  const groups: { chapter: string; items: Annotation[] }[] = []
  for (const a of visible) {
    const chapter = a.chapter || t.common.noChapter
    const last = groups[groups.length - 1]
    if (last?.chapter === chapter) last.items.push(a)
    else groups.push({ chapter, items: [a] })
  }

  return (
    <SidePanel
      side="right"
      title={t.annotations.title}
      onClose={onClose}
      actions={
        <button className="r-btn" title={t.annotations.exportMarkdown} aria-label={t.annotations.exportMarkdown} disabled={!annotations.length} onClick={exportMarkdown}>
          <Download size={16} />
        </button>
      }
    >
      <div className="sticky top-0 z-10 bg-(--r-panel) p-3 pb-2">
        <div className="flex rounded-lg bg-(--r-hover) p-0.5 text-[12px]">
          {(['highlight', 'bookmark'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md transition-colors ${
                tab === k ? 'bg-(--r-bg) font-semibold shadow-sm' : 'text-(--r-muted)'
              }`}
            >
              {k === 'highlight' ? t.annotations.highlights : t.annotations.bookmarks}
              <span className="text-(--r-faint) tabular-nums">{counts[k]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="px-2 pb-3">
        {groups.length === 0 && (
          <p className="px-6 py-10 text-center text-[13px] leading-relaxed text-(--r-muted)">
            {tab === 'highlight'
              ? t.annotations.emptyHighlights
              : t.annotations.emptyBookmarks}
          </p>
        )}
        {groups.map((g, i) => (
          <section key={i} className="mb-1">
            <h3 className="truncate px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-(--r-muted) uppercase">{g.chapter}</h3>
            {g.items.map((a) => (
              <div
                key={a.id}
                role="button"
                tabIndex={0}
                onClick={() => onGo(a)}
                onKeyDown={(e) => e.key === 'Enter' && onGo(a)}
                className="group relative flex gap-3 rounded-lg px-2 py-2.5 hover:bg-(--r-hover)"
              >
                {a.kind === 'highlight' ? (
                  <span className="w-1 shrink-0 rounded-full" style={{ background: HIGHLIGHT_COLORS[a.color ?? 'yellow'].hex }} />
                ) : (
                  <Bookmark size={15} className="mt-0.5 shrink-0 text-accent-text" fill="currentColor" />
                )}
                <div className="min-w-0 flex-1">
                  {a.text && (
                    <p className={`line-clamp-4 text-[13px] leading-snug ${a.kind === 'highlight' ? 'font-serif' : 'text-(--r-muted)'}`}>
                      {a.text}
                    </p>
                  )}
                  {a.note && <p className="mt-1.5 text-[12px] leading-snug whitespace-pre-line italic">{a.note}</p>}
                  <p className="mt-1 text-[11px] text-(--r-faint)">{formatShortDate(a.created_at)}</p>
                </div>
                <div className="absolute top-1.5 right-1.5 hidden gap-0.5 rounded-md bg-(--r-panel) group-hover:flex">
                  {a.kind === 'highlight' && (
                    <button
                      className="r-btn size-7"
                      title={a.note ? t.common.editNote : t.common.addNote}
                      onClick={(e) => {
                        e.stopPropagation()
                        onEditNote(a)
                      }}
                    >
                      <MessageSquareText size={14} />
                    </button>
                  )}
                  <button
                    className="r-btn size-7"
                    title={t.common.delete}
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete(a)
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>
    </SidePanel>
  )
}

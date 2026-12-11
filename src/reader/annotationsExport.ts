import type { Annotation } from '../db/types'
import { getT } from '../i18n'
import { formatDate } from '../lib/format'

/** Exporta subrayados, notas y marcadores a Markdown (anotaciones ya ordenadas). */
export function annotationsToMarkdown(
  book: { title: string; author: string },
  annotations: Annotation[],
  exportedAt = Date.now(),
): string {
  const t = getT()
  const lines: string[] = [`# ${book.title}`]
  if (book.author) lines.push('', `*${book.author}*`)
  lines.push('', t.annotations.exportedOn(formatDate(exportedAt)))

  const highlights = annotations.filter((a) => a.kind === 'highlight')
  const bookmarks = annotations.filter((a) => a.kind === 'bookmark')

  if (highlights.length) {
    lines.push('', `## ${t.annotations.highlightsAndNotes}`)
    let chapter: string | null | undefined
    for (const a of highlights) {
      if (a.chapter !== chapter) {
        chapter = a.chapter
        if (chapter) lines.push('', `### ${chapter}`)
      }
      lines.push('', ...(a.text ?? '').split('\n').map((l) => `> ${l}`))
      if (a.note) lines.push('', a.note)
    }
  }

  if (bookmarks.length) {
    lines.push('', `## ${t.annotations.bookmarks}`, '')
    for (const b of bookmarks) lines.push(`- ${b.chapter ?? t.common.noChapter}${b.text ? ` — “${b.text}…”` : ''}`)
  }

  return lines.join('\n') + '\n'
}

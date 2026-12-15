import { execute, now, select, uid } from './client'
import type { Annotation } from './types'

export const listAnnotations = (bookId: string) =>
  select<Annotation>('SELECT * FROM annotations WHERE book_id = $1 ORDER BY created_at', [bookId])

export type NewAnnotation = Omit<Annotation, 'id' | 'created_at' | 'updated_at'>

export async function insertAnnotation(a: NewAnnotation): Promise<Annotation> {
  const row: Annotation = { ...a, id: uid(), created_at: now(), updated_at: now() }
  await execute(
    `INSERT INTO annotations (id, book_id, kind, cfi, color, style, text, note, chapter, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [row.id, row.book_id, row.kind, row.cfi, row.color, row.style, row.text, row.note, row.chapter, row.created_at, row.updated_at],
  )
  return row
}

export async function updateAnnotation(
  a: Annotation,
  patch: Partial<Pick<Annotation, 'color' | 'style' | 'note'>>,
): Promise<Annotation> {
  const next = { ...a, ...patch, updated_at: now() }
  await execute('UPDATE annotations SET color = $1, style = $2, note = $3, updated_at = $4 WHERE id = $5', [
    next.color,
    next.style,
    next.note,
    next.updated_at,
    a.id,
  ])
  return next
}

export const deleteAnnotation = (id: string) => execute('DELETE FROM annotations WHERE id = $1', [id])

/** Every highlight, note and bookmark of every book. */
export const listAllAnnotations = () => select<Annotation>('SELECT * FROM annotations ORDER BY created_at')

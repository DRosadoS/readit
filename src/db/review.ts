import { select } from './client'
import type { ReviewNote, ReviewSession } from '../review/review'

/** Reading sessions that started in [from, to) (ms). */
export const sessionsBetween = (from: number, to: number) =>
  select<ReviewSession>('SELECT book_id, started_at, seconds FROM reading_sessions WHERE started_at >= $1 AND started_at < $2', [from, to])

/** Highlights and bookmarks created in [from, to) (ms). */
export const notesBetween = (from: number, to: number) =>
  select<ReviewNote>('SELECT kind, note, created_at FROM annotations WHERE created_at >= $1 AND created_at < $2', [from, to])

const YEAR = (column: string) => `CAST(strftime('%Y', ${column} / 1000, 'unixepoch', 'localtime') AS INTEGER)`

/** Years in which something was read or noted. */
export async function yearsWithActivity(): Promise<number[]> {
  const rows = await select<{ year: number }>(
    `SELECT ${YEAR('started_at')} AS year FROM reading_sessions
     UNION SELECT ${YEAR('created_at')} AS year FROM annotations`,
  )
  return rows.map((r) => r.year)
}

import { execute, now, select, uid } from './client'

/** Crea la sesión al registrar el primer segundo de lectura (no quedan sesiones vacías). */
export async function createSession(bookId: string, startedAt: number, seconds: number, startFraction: number | null, endFraction: number | null) {
  const id = uid()
  await execute(
    `INSERT INTO reading_sessions (id, book_id, started_at, ended_at, seconds, start_fraction, end_fraction)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, bookId, startedAt, now(), seconds, startFraction, endFraction],
  )
  return id
}

export const updateSession = (id: string, seconds: number, endFraction: number | null) =>
  execute('UPDATE reading_sessions SET seconds = $1, ended_at = $2, end_fraction = $3 WHERE id = $4', [
    seconds,
    now(),
    endFraction,
    id,
  ])

export interface DaySeconds {
  day: string // YYYY-MM-DD en hora local
  seconds: number
}

const DAY = `date(started_at / 1000, 'unixepoch', 'localtime')`

export const dailySeconds = () =>
  select<DaySeconds>(`SELECT ${DAY} AS day, SUM(seconds) AS seconds FROM reading_sessions GROUP BY day ORDER BY day`)

export async function secondsForBook(bookId: string): Promise<number> {
  const rows = await select<{ s: number | null }>('SELECT SUM(seconds) AS s FROM reading_sessions WHERE book_id = $1', [bookId])
  return rows[0]?.s ?? 0
}

export const perBookSeconds = (limit: number) =>
  select<{ book_id: string; seconds: number }>(
    `SELECT book_id, SUM(seconds) AS seconds FROM reading_sessions
     WHERE book_id IS NOT NULL GROUP BY book_id ORDER BY seconds DESC LIMIT $1`,
    [limit],
  )

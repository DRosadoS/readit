import type { Book } from '../db/types'
import { getLocale, getT } from '../i18n'
import { formatMinutes } from '../lib/format'
import { computeStreaks, dayKey, type DayValue } from '../stats/streaks'

export interface ReviewSession {
  book_id: string | null
  started_at: number
  seconds: number
}

export interface ReviewNote {
  kind: 'highlight' | 'bookmark'
  note: string | null
  created_at: number
}

export interface ReviewInput {
  books: Book[]
  sessions: ReviewSession[]
  notes: ReviewNote[]
}

export interface YearReview {
  year: number
  totalSeconds: number
  daysRead: number
  sessionCount: number
  /** Longest run of days in a row with any reading. */
  bestStreak: number
  longestDay: DayValue | null
  /** Seconds read in each month, January first. */
  months: number[]
  busiestMonth: number | null
  /** Seconds read on each weekday, Sunday first (like `Date.getDay()`). */
  weekdays: number[]
  favoriteWeekday: number | null
  /** Books finished in the year, in the order they were finished. */
  finished: Book[]
  /** The books read for the longest, up to five. */
  topBooks: { book: Book; seconds: number }[]
  highlights: number
  notes: number
  bookmarks: number
  /** False when nothing at all was read, finished or noted in the year. */
  hasData: boolean
}

/** [start, end) of a calendar year in local time, in ms. */
export const yearRange = (year: number): [number, number] => [new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime()]

const inYear = (ms: number, [from, to]: [number, number]) => ms >= from && ms < to

const argMax = (values: number[]): number | null => {
  let best = -1
  let index: number | null = null
  values.forEach((v, i) => {
    if (v > best && v > 0) {
      best = v
      index = i
    }
  })
  return index
}

/** The years that have something to show, most recent first. Always includes `current`. */
export function availableYears({ books, sessions, notes }: ReviewInput, current: number): number[] {
  const years = new Set<number>([current])
  for (const s of sessions) years.add(new Date(s.started_at).getFullYear())
  for (const n of notes) years.add(new Date(n.created_at).getFullYear())
  for (const b of books) if (b.status === 'finished' && b.finished_at) years.add(new Date(b.finished_at).getFullYear())
  return [...years].sort((a, b) => b - a)
}

export function buildReview(year: number, { books, sessions, notes }: ReviewInput): YearReview {
  const range = yearRange(year)
  const mine = sessions.filter((s) => inYear(s.started_at, range) && s.seconds > 0)

  const months = Array<number>(12).fill(0)
  const weekdays = Array<number>(7).fill(0)
  const perDay = new Map<string, number>()
  const perBook = new Map<string, number>()
  for (const s of mine) {
    const d = new Date(s.started_at)
    months[d.getMonth()] += s.seconds
    weekdays[d.getDay()] += s.seconds
    const key = dayKey(d)
    perDay.set(key, (perDay.get(key) ?? 0) + s.seconds)
    if (s.book_id) perBook.set(s.book_id, (perBook.get(s.book_id) ?? 0) + s.seconds)
  }
  const days: DayValue[] = [...perDay].map(([day, seconds]) => ({ day, seconds }))
  const longestDay = days.reduce<DayValue | null>((best, d) => (!best || d.seconds > best.seconds ? d : best), null)

  const byId = new Map(books.map((b) => [b.id, b]))
  const topBooks = [...perBook]
    .flatMap(([id, seconds]) => (byId.has(id) ? [{ book: byId.get(id)!, seconds }] : []))
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 5)

  const finished = books
    .filter((b) => b.status === 'finished' && b.finished_at !== null && inYear(b.finished_at, range))
    .sort((a, b) => a.finished_at! - b.finished_at!)

  const written = notes.filter((n) => inYear(n.created_at, range))
  const highlights = written.filter((n) => n.kind === 'highlight').length
  const bookmarks = written.length - highlights
  const withNote = written.filter((n) => n.kind === 'highlight' && n.note).length

  const totalSeconds = months.reduce((a, b) => a + b, 0)
  return {
    year,
    totalSeconds,
    daysRead: days.length,
    sessionCount: mine.length,
    bestStreak: days.length ? computeStreaks(days, 1, new Date(year, 11, 31)).best : 0,
    longestDay,
    months,
    busiestMonth: argMax(months),
    weekdays,
    favoriteWeekday: argMax(weekdays),
    finished,
    topBooks,
    highlights,
    notes: withNote,
    bookmarks,
    hasData: totalSeconds > 0 || finished.length > 0 || written.length > 0,
  }
}

const monthName = (month: number) => new Intl.DateTimeFormat(getLocale(), { month: 'long' }).format(new Date(2000, month, 1))
const weekdayName = (day: number) => new Intl.DateTimeFormat(getLocale(), { weekday: 'long' }).format(new Date(2000, 0, 2 + day))

export const minutesOf = (seconds: number) => Math.floor(seconds / 60)

/** A short plain-text version of the review, to paste anywhere. */
export function reviewToText(r: YearReview): string {
  const t = getT().year
  const lines = [t.textTitle(r.year), '']
  lines.push(`${t.booksFinished}: ${r.finished.length}`)
  lines.push(`${t.timeRead}: ${formatMinutes(minutesOf(r.totalSeconds))}`)
  lines.push(`${t.daysRead}: ${r.daysRead}`)
  if (r.bestStreak) lines.push(`${t.bestStreak}: ${getT().stats.days(r.bestStreak)}`)
  if (r.busiestMonth !== null) lines.push(`${t.busiestMonth}: ${monthName(r.busiestMonth)}`)
  if (r.favoriteWeekday !== null) lines.push(`${t.favoriteDay}: ${weekdayName(r.favoriteWeekday)}`)
  lines.push(`${t.highlights}: ${r.highlights}`, `${t.notes}: ${r.notes}`)
  if (r.finished.length) {
    lines.push('', `${t.finishedTitle}:`)
    for (const b of r.finished) lines.push(`- ${b.title}${b.author ? ` — ${b.author}` : ''}`)
  }
  return lines.join('\n') + '\n'
}

export { monthName, weekdayName }

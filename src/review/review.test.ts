import { describe, expect, it } from 'vitest'
import type { Book } from '../db/types'
import { availableYears, buildReview, reviewToText, yearRange, type ReviewInput } from './review'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()

const book = (id: string, over: Partial<Book> = {}): Book => ({
  id,
  hash: id,
  title: `Book ${id}`,
  author: '',
  language: null,
  publisher: null,
  description: null,
  format: 'epub',
  file_path: `library/${id}.epub`,
  cover_path: null,
  added_at: 1,
  last_opened_at: null,
  progress: 0,
  location_cfi: null,
  status: 'reading',
  finished_at: null,
  ...over,
})

const empty: ReviewInput = { books: [], sessions: [], notes: [] }

describe('buildReview', () => {
  it('has no data for an empty year', () => {
    const r = buildReview(2026, empty)
    expect(r.hasData).toBe(false)
    expect(r.totalSeconds).toBe(0)
    expect(r.months).toHaveLength(12)
    expect(r.busiestMonth).toBeNull()
    expect(r.favoriteWeekday).toBeNull()
    expect(r.longestDay).toBeNull()
    expect(r.bestStreak).toBe(0)
  })

  it('only counts what happened in the year', () => {
    const r = buildReview(2026, {
      ...empty,
      sessions: [
        { book_id: 'a', started_at: at(2025, 12, 31, 23), seconds: 600 },
        { book_id: 'a', started_at: at(2026, 1, 1, 0), seconds: 100 },
        { book_id: 'a', started_at: at(2026, 12, 31, 23), seconds: 200 },
        { book_id: 'a', started_at: at(2027, 1, 1, 0), seconds: 900 },
      ],
    })
    expect(r.totalSeconds).toBe(300)
    expect(r.months[0]).toBe(100)
    expect(r.months[11]).toBe(200)
    expect(r.daysRead).toBe(2)
  })

  it('finds the busiest month, the favorite weekday and the longest day', () => {
    const r = buildReview(2026, {
      ...empty,
      sessions: [
        { book_id: 'a', started_at: at(2026, 3, 2), seconds: 1000 }, // Monday
        { book_id: 'a', started_at: at(2026, 3, 2, 20), seconds: 500 }, // same day
        { book_id: 'a', started_at: at(2026, 3, 9), seconds: 700 }, // Monday
        { book_id: 'a', started_at: at(2026, 5, 6), seconds: 900 }, // Wednesday
      ],
    })
    expect(r.busiestMonth).toBe(2)
    expect(r.favoriteWeekday).toBe(1)
    expect(r.longestDay).toEqual({ day: '2026-03-02', seconds: 1500 })
    expect(r.sessionCount).toBe(4)
    expect(r.daysRead).toBe(3)
  })

  it('computes the longest run of days in a row, not counting other years', () => {
    const day = (d: number) => ({ book_id: 'a', started_at: at(2026, 6, d), seconds: 60 })
    const r = buildReview(2026, {
      ...empty,
      sessions: [day(1), day(2), day(3), day(10), day(11), { book_id: 'a', started_at: at(2025, 12, 31), seconds: 60 }],
    })
    expect(r.bestStreak).toBe(3)
  })

  it('ignores sessions with no time', () => {
    expect(buildReview(2026, { ...empty, sessions: [{ book_id: null, started_at: at(2026, 2, 2), seconds: 0 }] }).hasData).toBe(false)
  })

  it('lists the finished books of the year in the order they were finished', () => {
    const r = buildReview(2026, {
      ...empty,
      books: [
        book('late', { status: 'finished', finished_at: at(2026, 9, 1) }),
        book('early', { status: 'finished', finished_at: at(2026, 2, 1) }),
        book('last-year', { status: 'finished', finished_at: at(2025, 12, 31) }),
        book('reading', { status: 'reading', finished_at: at(2026, 4, 1) }),
        book('no-date', { status: 'finished', finished_at: null }),
      ],
    })
    expect(r.finished.map((b) => b.id)).toEqual(['early', 'late'])
    expect(r.hasData).toBe(true)
  })

  it('ranks the most read books and skips the ones that were deleted', () => {
    const s = (book_id: string | null, seconds: number) => ({ book_id, started_at: at(2026, 4, 4), seconds })
    const r = buildReview(2026, {
      ...empty,
      books: [book('a'), book('b'), book('c')],
      sessions: [s('a', 100), s('b', 900), s('b', 100), s('c', 500), s('gone', 5000), s(null, 7000)],
    })
    expect(r.topBooks.map((t) => [t.book.id, t.seconds])).toEqual([['b', 1000], ['c', 500], ['a', 100]])
    // Time on deleted books still counts as reading time
    expect(r.totalSeconds).toBe(100 + 1000 + 500 + 5000 + 7000)
  })

  it('keeps at most five books', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    const r = buildReview(2026, {
      ...empty,
      books: ids.map((id) => book(id)),
      sessions: ids.map((id, i) => ({ book_id: id, started_at: at(2026, 4, 4), seconds: 100 + i })),
    })
    expect(r.topBooks).toHaveLength(5)
    expect(r.topBooks[0].book.id).toBe('g')
  })

  it('counts highlights, notes written and bookmarks created in the year', () => {
    const r = buildReview(2026, {
      ...empty,
      notes: [
        { kind: 'highlight', note: 'x', created_at: at(2026, 1, 5) },
        { kind: 'highlight', note: null, created_at: at(2026, 1, 6) },
        { kind: 'bookmark', note: null, created_at: at(2026, 1, 7) },
        { kind: 'highlight', note: 'old', created_at: at(2025, 1, 7) },
      ],
    })
    expect([r.highlights, r.notes, r.bookmarks]).toEqual([2, 1, 1])
    expect(r.hasData).toBe(true)
  })
})

describe('availableYears', () => {
  it('lists every year with activity, newest first, and always the current one', () => {
    const years = availableYears(
      {
        books: [book('a', { status: 'finished', finished_at: at(2023, 5, 5) })],
        sessions: [{ book_id: 'a', started_at: at(2024, 1, 1), seconds: 10 }],
        notes: [{ kind: 'bookmark', note: null, created_at: at(2022, 1, 1) }],
      },
      2026,
    )
    expect(years).toEqual([2026, 2024, 2023, 2022])
  })

  it('has the current year even with nothing', () => {
    expect(availableYears(empty, 2026)).toEqual([2026])
  })
})

describe('yearRange', () => {
  it('spans the whole calendar year', () => {
    const [from, to] = yearRange(2026)
    expect(from).toBe(at(2026, 1, 1, 0))
    expect(to).toBe(at(2027, 1, 1, 0))
  })
})

describe('reviewToText', () => {
  it('writes a short summary with the finished books', () => {
    const r = buildReview(2026, {
      books: [book('a', { title: 'Dune', author: 'Frank Herbert', status: 'finished', finished_at: at(2026, 2, 1) })],
      sessions: [{ book_id: 'a', started_at: at(2026, 2, 2), seconds: 3600 }],
      notes: [],
    })
    const text = reviewToText(r)
    expect(text.split('\n')[0]).toContain('2026')
    expect(text).toContain('1 h')
    expect(text).toContain('- Dune — Frank Herbert')
    expect(text.endsWith('\n')).toBe(true)
  })
})

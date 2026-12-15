import { ArrowLeft, ChevronLeft, ChevronRight, ClipboardCopy, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { notesBetween, sessionsBetween, yearsWithActivity } from '../db/review'
import { useLocale, useT } from '../i18n'
import { BookCover } from '../library/BookCover'
import { errorMessage, formatMinutes, formatWeekdayDate } from '../lib/format'
import { useLibrary } from '../stores/library'
import { toast } from '../stores/toasts'
import { buildReview, minutesOf, monthName, reviewToText, weekdayName, yearRange, type YearReview } from './review'

function Card({ title, subtitle, children, className = '' }: { title: string; subtitle?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-elevated/70 p-5 ${className}`}>
      <h2 className="text-[14px] font-semibold">{title}</h2>
      {subtitle && <p className="mt-0.5 text-[12px] text-muted">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-line bg-elevated/70 p-4">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="mt-1 font-display text-[26px] leading-tight font-semibold">{value}</div>
      {detail && <div className="mt-0.5 text-[12px] text-subtle">{detail}</div>}
    </div>
  )
}

function MonthBars({ review }: { review: YearReview }) {
  const t = useT()
  const locale = useLocale()
  const max = Math.max(1, ...review.months)
  const short = (m: number) => new Intl.DateTimeFormat(locale, { month: 'short' }).format(new Date(2000, m, 1))
  return (
    <div className="flex gap-2" role="img" aria-label={t.year.monthByMonth}>
      {review.months.map((seconds, m) => {
        const busiest = m === review.busiestMonth
        return (
          <div key={m} className="flex min-w-0 flex-1 flex-col items-center gap-1.5" title={t.year.monthMinutes(monthName(m), minutesOf(seconds))}>
            <div className="flex h-36 w-full items-end justify-center">
              <div
                className="w-full max-w-[30px] rounded-t-[4px] bg-(--chart-mark)"
                style={{ height: `${(seconds / max) * 100}%`, minHeight: seconds > 0 ? 3 : 0, opacity: busiest || seconds === 0 ? 1 : 0.55 }}
              />
            </div>
            <span className={`w-full truncate text-center text-[11px] ${busiest ? 'font-semibold text-fg' : 'text-subtle'}`}>{short(m)}</span>
          </div>
        )
      })}
    </div>
  )
}

/** The reading of a whole year: time, books finished, habits and notes. Shown inside the Statistics screen. */
export function YearReviewView() {
  const t = useT()
  useLocale() // re-render when the language changes
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const books = useLibrary((s) => s.books)
  const thisYear = new Date().getFullYear()
  const year = Number(params.get('year')) || thisYear

  const [years, setYears] = useState<number[]>([])
  const [data, setData] = useState<{ year: number; sessions: Awaited<ReturnType<typeof sessionsBetween>>; notes: Awaited<ReturnType<typeof notesBetween>> } | null>(null)

  useEffect(() => {
    void yearsWithActivity().then(setYears).catch(() => setYears([]))
  }, [])

  useEffect(() => {
    let current = true
    const [from, to] = yearRange(year)
    Promise.all([sessionsBetween(from, to), notesBetween(from, to)])
      .then(([sessions, notes]) => current && setData({ year, sessions, notes }))
      .catch((e) => {
        console.error(e)
        toast(errorMessage(e), 'error')
      })
    return () => {
      current = false
    }
  }, [year])

  const review = useMemo(() => (data?.year === year ? buildReview(year, { books, sessions: data.sessions, notes: data.notes }) : null), [data, year, books])

  // Years with data, plus the books finished in other years (those live in the library, not in the queries above)
  const known = useMemo(() => {
    const all = new Set<number>([...years, thisYear, year])
    for (const b of books) if (b.status === 'finished' && b.finished_at) all.add(new Date(b.finished_at).getFullYear())
    return [...all].sort((a, b) => a - b)
  }, [years, books, thisYear, year])
  const previous = [...known].reverse().find((y) => y < year)
  const next = known.find((y) => y > year)
  const go = (y: number | undefined) => y && setParams({ year: String(y) }, { replace: true })

  const copy = async () => {
    if (!review) return
    try {
      await navigator.clipboard.writeText(reviewToText(review))
      toast(t.year.copied, 'success')
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  const maxBook = Math.max(1, ...(review?.topBooks.map((b) => b.seconds) ?? []))
  const longest = review?.longestDay ? (() => {
    const [y, m, d] = review.longestDay.day.split('-').map(Number)
    return { date: new Date(y, m - 1, d), seconds: review.longestDay.seconds }
  })() : null

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex items-end justify-between gap-4 px-8 pt-7 pb-5">
        <div>
          <button className="mb-2 flex items-center gap-1.5 text-[12px] text-muted hover:text-fg" onClick={() => navigate('/stats')}>
            <ArrowLeft size={13} /> {t.sidebar.stats}
          </button>
          <h1 className="font-display text-[28px] leading-tight font-semibold">{t.year.title}</h1>
          <p className="mt-0.5 text-[13px] text-muted">{t.year.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn" disabled={!review?.hasData} onClick={() => void copy()}>
            <ClipboardCopy size={14} /> {t.year.copy}
          </button>
          <div className="flex items-center gap-1">
            <button className="icon-btn size-8" aria-label={t.year.previousYear} disabled={!previous} onClick={() => go(previous)}>
              <ChevronLeft size={16} />
            </button>
            <span className="w-14 text-center font-display text-[16px] font-semibold tabular-nums">{year}</span>
            <button className="icon-btn size-8" aria-label={t.year.nextYear} disabled={!next} onClick={() => go(next)}>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {review && !review.hasData && (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-3 px-8 py-20 text-center">
          <Sparkles size={40} className="text-subtle" strokeWidth={1.5} />
          <p className="text-[15px] font-semibold">{t.year.emptyTitle(year)}</p>
          <p className="text-[13px] leading-relaxed text-muted">{t.year.emptyHint}</p>
        </div>
      )}

      {review?.hasData && (
        <div className="space-y-4 px-8 pb-10">
          <section className="overflow-hidden rounded-2xl p-7 text-white" style={{ backgroundImage: 'var(--gradient-primary)' }}>
            <p className="text-[13px] font-medium opacity-80">{t.year.heroLead(year)}</p>
            <p className="mt-1 font-display text-[44px] leading-none font-semibold tracking-tight">
              {review.totalSeconds ? formatMinutes(minutesOf(review.totalSeconds)) : '0 min'}
            </p>
          </section>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Tile label={t.year.booksFinished} value={String(review.finished.length)} />
            <Tile label={t.year.daysRead} value={String(review.daysRead)} detail={review.daysRead ? t.year.perDay(formatMinutes(Math.round(minutesOf(review.totalSeconds) / review.daysRead))) : undefined} />
            <Tile label={t.year.bestStreak} value={t.stats.days(review.bestStreak)} detail={t.year.streakDetail} />
            <Tile label={t.year.highlights} value={String(review.highlights)} detail={t.year.notesDetail(review.notes)} />
          </div>

          <Card title={t.year.monthByMonth} subtitle={t.year.monthByMonthHint}>
            <MonthBars review={review} />
          </Card>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card title={t.year.habits}>
              <dl className="space-y-3 text-[13px]">
                {review.busiestMonth !== null && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">{t.year.busiestMonth}</dt>
                    <dd className="font-medium capitalize">{monthName(review.busiestMonth)}</dd>
                  </div>
                )}
                {review.favoriteWeekday !== null && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">{t.year.favoriteDay}</dt>
                    <dd className="font-medium capitalize">{weekdayName(review.favoriteWeekday)}</dd>
                  </div>
                )}
                {longest && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">{t.year.longestDay}</dt>
                    <dd className="text-right font-medium">
                      {formatMinutes(minutesOf(longest.seconds))}
                      <span className="block text-[12px] font-normal text-subtle">{formatWeekdayDate(longest.date)}</span>
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-muted">{t.year.sessions}</dt>
                  <dd className="font-medium tabular-nums">{review.sessionCount}</dd>
                </div>
              </dl>
            </Card>

            <Card title={t.year.mostRead} subtitle={t.year.mostReadHint}>
              {review.topBooks.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-muted">{t.year.noTime}</p>
              ) : (
                <ul className="space-y-3">
                  {review.topBooks.map(({ book, seconds }) => (
                    <li key={book.id}>
                      <button className="w-full text-left" onClick={() => navigate(`/read/${book.id}`)} title={book.title}>
                        <div className="mb-1 truncate text-[13px]">{book.title}</div>
                        <div className="flex items-center gap-2">
                          <div className="h-2.5 rounded-r-[4px] bg-(--chart-mark)" style={{ width: `calc(${(seconds / maxBook) * 100}% - 90px)`, minWidth: 3 }} />
                          <span className="shrink-0 text-[12px] text-muted tabular-nums">{formatMinutes(minutesOf(seconds))}</span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card title={t.stats.finishedIn(year)} subtitle={t.common.books(review.finished.length)}>
            {review.finished.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted">{t.year.noFinished}</p>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-4">
                {review.finished.map((b) => (
                  <button key={b.id} className="flex h-[108px] items-end justify-center" title={b.title} onClick={() => navigate(`/read/${b.id}`)}>
                    <BookCover book={b} />
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  )
}

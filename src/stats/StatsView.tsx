import { Minus, Plus, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { dailySeconds, perBookSeconds } from '../db/sessions'
import { useT } from '../i18n'
import { BookCover } from '../library/BookCover'
import { formatMinutes } from '../lib/format'
import { YearReviewView } from '../review/YearReviewView'
import { useLibrary } from '../stores/library'
import { GOAL_OPTIONS, stepGoal, useSettings } from '../stores/settings'
import { DailyBars, GoalRing } from './charts'
import { computeStreaks, dayKey, lastNDays, secondsOn, type DayValue } from './streaks'

function Card({ title, subtitle, children, className = '' }: { title: string; subtitle?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-elevated/70 p-5 ${className}`}>
      <h2 className="text-[14px] font-semibold">{title}</h2>
      {subtitle && <p className="mt-0.5 text-[12px] text-muted">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function StatTile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-line bg-elevated/70 p-4">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="mt-1 font-display text-[26px] leading-tight font-semibold">{value}</div>
      {detail && <div className="mt-0.5 text-[12px] text-subtle">{detail}</div>}
    </div>
  )
}

/** Statistics; with `?year=` it shows the review of that year instead. */
export function StatsView() {
  const [params] = useSearchParams()
  return params.has('year') ? <YearReviewView /> : <Overview />
}

function Overview() {
  const navigate = useNavigate()
  const t = useT()
  const books = useLibrary((s) => s.books)
  const goal = useSettings((s) => s.dailyGoalMinutes)
  const setSetting = useSettings((s) => s.set)
  const [days, setDays] = useState<DayValue[] | null>(null)
  const [perBook, setPerBook] = useState<{ book_id: string; seconds: number }[]>([])

  useEffect(() => {
    void dailySeconds().then(setDays)
    void perBookSeconds(8).then(setPerBook)
  }, [])

  const stats = useMemo(() => {
    if (!days) return null
    const today = new Date()
    const year = today.getFullYear()
    const finishedThisYear = books
      .filter((b) => b.status === 'finished' && b.finished_at && new Date(b.finished_at).getFullYear() === year)
      .sort((a, b) => (b.finished_at ?? 0) - (a.finished_at ?? 0))
    return {
      todayMinutes: Math.floor(secondsOn(days, dayKey(today)) / 60),
      streaks: computeStreaks(days, goal * 60, today),
      last30: lastNDays(days, 30, today),
      totalSeconds: days.reduce((n, d) => n + d.seconds, 0),
      daysRead: days.filter((d) => d.seconds > 0).length,
      finishedThisYear,
      year,
    }
  }, [days, books, goal])

  const changeGoal = (dir: 1 | -1) => setSetting('dailyGoalMinutes', stepGoal(goal, dir))

  const bookRows = perBook
    .map((r) => ({ ...r, book: books.find((b) => b.id === r.book_id) }))
    .filter((r) => r.book)
  const maxSeconds = Math.max(1, ...bookRows.map((r) => r.seconds))

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex items-end justify-between gap-4 px-8 pt-7 pb-6">
        <div>
          <h1 className="font-display text-[28px] leading-tight font-semibold">{t.stats.title}</h1>
          <p className="mt-0.5 text-[13px] text-muted">{t.stats.subtitle}</p>
        </div>
        <button className="btn shrink-0" onClick={() => navigate(`/stats?year=${new Date().getFullYear()}`)}>
          <Sparkles size={14} /> {t.year.open}
        </button>
      </div>

      {stats && (
        <div className="grid gap-4 px-8 pb-10 xl:grid-cols-[320px_1fr]">
          <Card title={t.stats.dailyGoal} subtitle={stats.todayMinutes >= goal ? t.stats.goalReached : t.stats.minutesToday}>
            <div className="flex flex-col items-center gap-5">
              <GoalRing minutes={stats.todayMinutes} goal={goal} />
              <div className="flex items-center gap-3">
                <button className="btn size-8 px-0" aria-label={t.stats.decreaseGoal} onClick={() => changeGoal(-1)} disabled={goal <= GOAL_OPTIONS[0]}>
                  <Minus size={14} />
                </button>
                <span className="w-28 text-center text-[13px]">
                  {t.stats.goal} <strong>{goal} min</strong>
                </span>
                <button
                  className="btn size-8 px-0"
                  aria-label={t.stats.increaseGoal}
                  onClick={() => changeGoal(1)}
                  disabled={goal >= GOAL_OPTIONS[GOAL_OPTIONS.length - 1]}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
            <StatTile label={t.stats.currentStreak} value={t.stats.days(stats.streaks.current)} detail={t.stats.streakDetail} />
            <StatTile label={t.stats.bestStreak} value={t.stats.days(stats.streaks.best)} />
            <StatTile
              label={t.stats.totalTime}
              value={stats.totalSeconds ? formatMinutes(Math.floor(stats.totalSeconds / 60)) : '0 min'}
              detail={t.stats.readingDays(stats.daysRead)}
            />
            <StatTile
              label={t.stats.finishedIn(stats.year)}
              value={String(stats.finishedThisYear.length)}
              detail={t.stats.booksWord(stats.finishedThisYear.length)}
            />
          </div>

          <Card title={t.stats.minutesPerDay} subtitle={t.stats.last30} className="xl:col-span-2">
            <DailyBars days={stats.last30} goalMinutes={goal} />
          </Card>

          <Card title={t.stats.timePerBook} subtitle={t.stats.timePerBookHint}>
            {bookRows.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted">{t.stats.startReading}</p>
            ) : (
              <ul className="space-y-3">
                {bookRows.map(({ book, seconds }) => (
                  <li key={book!.id}>
                    <button className="w-full text-left" onClick={() => navigate(`/read/${book!.id}`)} title={`${book!.title}: ${formatMinutes(Math.floor(seconds / 60))}`}>
                      <div className="mb-1 truncate text-[13px]">{book!.title}</div>
                      <div className="flex items-center gap-2">
                        <div
                          className="h-2.5 rounded-r-[4px] bg-(--chart-mark)"
                          style={{ width: `calc(${(seconds / maxSeconds) * 100}% - 90px)`, minWidth: 3 }}
                        />
                        <span className="shrink-0 text-[12px] text-muted tabular-nums">{formatMinutes(Math.floor(seconds / 60))}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={t.stats.finishedIn(stats.year)} subtitle={t.common.books(stats.finishedThisYear.length)}>
            {stats.finishedThisYear.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted">{t.stats.finishedEmpty}</p>
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-4">
                {stats.finishedThisYear.map((b) => (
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

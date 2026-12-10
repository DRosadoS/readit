import { Minus, Plus } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { dailySeconds, perBookSeconds } from '../db/sessions'
import { BookCover } from '../library/BookCover'
import { formatMinutes } from '../lib/format'
import { useLibrary } from '../stores/library'
import { useSettings } from '../stores/settings'
import { DailyBars, GoalRing } from './charts'
import { computeStreaks, dayKey, lastNDays, secondsOn, type DayValue } from './streaks'

const GOAL_OPTIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120]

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

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function StatsView() {
  const navigate = useNavigate()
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

  const changeGoal = (dir: 1 | -1) => {
    const idx = GOAL_OPTIONS.findIndex((g) => g >= goal)
    const next = GOAL_OPTIONS[Math.max(0, Math.min(GOAL_OPTIONS.length - 1, (idx === -1 ? GOAL_OPTIONS.length - 1 : idx) + dir))]
    setSetting('dailyGoalMinutes', next)
  }

  const bookRows = perBook
    .map((r) => ({ ...r, book: books.find((b) => b.id === r.book_id) }))
    .filter((r) => r.book)
  const maxSeconds = Math.max(1, ...bookRows.map((r) => r.seconds))

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="px-8 pt-7 pb-6">
        <h1 className="font-display text-[28px] leading-tight font-semibold">Estadísticas</h1>
        <p className="mt-0.5 text-[13px] text-muted">Tu tiempo de lectura y tus metas</p>
      </div>

      {stats && (
        <div className="grid gap-4 px-8 pb-10 xl:grid-cols-[320px_1fr]">
          <Card title="Meta diaria" subtitle={stats.todayMinutes >= goal ? '¡Meta de hoy cumplida!' : 'Minutos leídos hoy'}>
            <div className="flex flex-col items-center gap-5">
              <GoalRing minutes={stats.todayMinutes} goal={goal} />
              <div className="flex items-center gap-3">
                <button className="btn size-8 px-0" aria-label="Reducir meta" onClick={() => changeGoal(-1)} disabled={goal <= GOAL_OPTIONS[0]}>
                  <Minus size={14} />
                </button>
                <span className="w-28 text-center text-[13px]">
                  Meta: <strong>{goal} min</strong>
                </span>
                <button
                  className="btn size-8 px-0"
                  aria-label="Aumentar meta"
                  onClick={() => changeGoal(1)}
                  disabled={goal >= GOAL_OPTIONS[GOAL_OPTIONS.length - 1]}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
            <StatTile label="Racha actual" value={plural(stats.streaks.current, 'día', 'días')} detail="Días seguidos cumpliendo la meta" />
            <StatTile label="Mejor racha" value={plural(stats.streaks.best, 'día', 'días')} />
            <StatTile
              label="Tiempo total"
              value={stats.totalSeconds ? formatMinutes(Math.floor(stats.totalSeconds / 60)) : '0 min'}
              detail={plural(stats.daysRead, 'día de lectura', 'días de lectura')}
            />
            <StatTile label={`Terminados en ${stats.year}`} value={String(stats.finishedThisYear.length)} detail="libros" />
          </div>

          <Card title="Minutos de lectura por día" subtitle="Últimos 30 días · la línea marca tu meta diaria" className="xl:col-span-2">
            <DailyBars days={stats.last30} goalMinutes={goal} />
          </Card>

          <Card title="Tiempo por libro" subtitle="Los libros a los que más tiempo has dedicado">
            {bookRows.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted">Empieza a leer para ver tus estadísticas.</p>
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

          <Card title={`Terminados en ${stats.year}`} subtitle={plural(stats.finishedThisYear.length, 'libro', 'libros')}>
            {stats.finishedThisYear.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted">Los libros que termines este año aparecerán aquí.</p>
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

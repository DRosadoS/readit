import { useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { formatShortDate, formatWeekdayDate } from '../lib/format'
import type { DayValue } from './streaks'

const parseDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

/** Paso "redondo" para el eje Y en minutos. */
function niceStep(max: number) {
  for (const step of [5, 10, 15, 20, 30, 60, 90, 120, 180, 240]) if (max / step <= 4) return step
  return Math.ceil(max / 4 / 60) * 60
}

/** Columna con el extremo de datos redondeado (4px) y la base recta. */
function columnPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, h, w / 2)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

/** Minutos leídos por día (una sola serie) con la meta diaria como línea de referencia. */
export function DailyBars({ days, goalMinutes }: { days: DayValue[]; goalMinutes: number }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const t = useT()
  const height = 200
  const m = { top: 14, right: 44, bottom: 24, left: 36 }
  const plotW = Math.max(0, width - m.left - m.right)
  const plotH = height - m.top - m.bottom

  const minutes = days.map((d) => d.seconds / 60)
  const step = niceStep(Math.max(goalMinutes, ...minutes, 1) * 1.1)
  const yMax = Math.ceil((Math.max(goalMinutes, ...minutes, 1) * 1.1) / step) * step
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step)
  const y = (v: number) => m.top + plotH - (v / yMax) * plotH
  const band = plotW / days.length
  const barW = Math.max(2, Math.min(24, band - 2, band * 0.72))
  const todayIndex = days.length - 1

  const hovered = hover !== null ? days[hover] : null

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={`${t.stats.minutesPerDay} · ${t.stats.last30}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.left} x2={m.left + plotW} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--fg-subtle)" className="tabular-nums">
                {t}
              </text>
            </g>
          ))}

          {/* Línea de meta (referencia) */}
          <line x1={m.left} x2={m.left + plotW} y1={y(goalMinutes)} y2={y(goalMinutes)} stroke="var(--fg-muted)" strokeWidth={1} />
          <text x={m.left + plotW + 6} y={y(goalMinutes)} dy="0.32em" fontSize={11} fill="var(--fg-muted)">
            {t.stats.goalLine}
          </text>

          {days.map((d, i) => {
            const v = minutes[i]
            const cx = m.left + band * i + band / 2
            const h = (v / yMax) * plotH
            return (
              <g key={d.day}>
                {v > 0 && (
                  <path
                    d={columnPath(cx - barW / 2, y(v), barW, h)}
                    fill="var(--chart-mark)"
                    opacity={hover === null || hover === i ? 1 : 0.45}
                  />
                )}
                {/* Zona de hover más grande que la barra */}
                <rect
                  x={m.left + band * i}
                  y={m.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={t.stats.dayMinutes(formatWeekdayDate(parseDay(d.day)), Math.floor(v))}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  style={{ outline: 'none' }}
                />
              </g>
            )
          })}

          {/* Etiqueta selectiva: solo el valor de hoy */}
          {minutes[todayIndex] > 0 && hover === null && (
            <text
              x={m.left + band * todayIndex + band / 2}
              y={y(minutes[todayIndex]) - 6}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--fg)"
              className="tabular-nums"
            >
              {Math.floor(minutes[todayIndex])}
            </text>
          )}

          {days.map((d, i) =>
            i % 7 === (days.length - 1) % 7 ? (
              <text
                key={d.day}
                x={m.left + band * i + band / 2}
                y={height - 6}
                textAnchor="middle"
                fontSize={11}
                fill="var(--fg-subtle)"
              >
                {i === todayIndex ? t.stats.today : formatShortDate(parseDay(d.day))}
              </text>
            ) : null,
          )}
        </svg>
      )}

      {hovered && hover !== null && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-elevated px-2.5 py-1.5 text-[12px] whitespace-nowrap shadow-pop"
          style={{ left: m.left + band * hover + band / 2, top: Math.max(0, y(minutes[hover]) - 8) }}
        >
          <div className="text-muted">{formatWeekdayDate(parseDay(hovered.day))}</div>
          <div className="font-semibold tabular-nums">{Math.floor(minutes[hover])} min</div>
        </div>
      )}

      {/* Vista de tabla para lectores de pantalla */}
      <table className="sr-only">
        <caption>{t.stats.minutesPerDay}</caption>
        <thead>
          <tr>
            <th>{t.stats.day}</th>
            <th>{t.stats.minutes}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d, i) => (
            <tr key={d.day}>
              <td>{formatWeekdayDate(parseDay(d.day))}</td>
              <td>{Math.floor(minutes[i])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Anillo de progreso de la meta diaria (medidor). */
export function GoalRing({ minutes, goal, size = 148 }: { minutes: number; goal: number; size?: number }) {
  const stroke = 12
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.min(1, minutes / Math.max(1, goal))
  const t = useT()
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={t.stats.ringLabel(minutes, goal)}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent-soft)" strokeWidth={stroke} />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--chart-mark)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${pct * c} ${c}`}
            style={{ transition: 'stroke-dasharray 400ms ease' }}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-[34px] leading-none font-semibold">{minutes}</span>
        <span className="mt-1 text-[12px] text-muted">{t.stats.ofGoal(goal)}</span>
      </div>
    </div>
  )
}

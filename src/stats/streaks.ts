// Cálculos puros de estadísticas (sin acceso a BD) para poder probarlos.

export interface DayValue {
  day: string // YYYY-MM-DD
  seconds: number
}

/** Fecha local → "YYYY-MM-DD" */
export function dayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDays(d: Date, n: number): Date {
  const out = new Date(d)
  out.setDate(out.getDate() + n)
  return out
}

/** Últimos `n` días (incluido hoy), con 0 en los días sin lectura. */
export function lastNDays(values: DayValue[], n: number, today = new Date()): DayValue[] {
  const map = new Map(values.map((v) => [v.day, v.seconds]))
  return Array.from({ length: n }, (_, i) => {
    const day = dayKey(addDays(today, i - n + 1))
    return { day, seconds: map.get(day) ?? 0 }
  })
}

/**
 * Rachas de días consecutivos en los que se cumplió la meta diaria.
 * La racha actual no se rompe si hoy todavía no se ha cumplido: cuenta hasta ayer.
 */
export function computeStreaks(values: DayValue[], goalSeconds: number, today = new Date()) {
  const met = new Set(values.filter((v) => v.seconds >= goalSeconds && v.seconds > 0).map((v) => v.day))

  let current = 0
  let cursor = met.has(dayKey(today)) ? today : addDays(today, -1)
  while (met.has(dayKey(cursor))) {
    current++
    cursor = addDays(cursor, -1)
  }

  let best = 0
  let run = 0
  let prev: Date | null = null
  for (const day of [...met].sort()) {
    const [y, m, d] = day.split('-').map(Number)
    const date = new Date(y, m - 1, d)
    run = prev && dayKey(addDays(prev, 1)) === day ? run + 1 : 1
    best = Math.max(best, run)
    prev = date
  }

  return { current, best: Math.max(best, current) }
}

export function secondsOn(values: DayValue[], day: string): number {
  return values.find((v) => v.day === day)?.seconds ?? 0
}

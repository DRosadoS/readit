const percent = new Intl.NumberFormat('es', { style: 'percent', maximumFractionDigits: 0 })
const dateFmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' })

/** Redondea hacia abajo: no se muestra «100 %» hasta llegar de verdad al final. */
export const formatPercent = (fraction: number) =>
  percent.format(Math.floor(Math.max(0, Math.min(1, fraction)) * 100 + 1e-9) / 100)

export const formatDate = (ms: number) => dateFmt.format(ms)
export const formatShortDate = (ms: number) => shortDate.format(ms)

/** 75 → "1 h 15 min", 0.4 → "< 1 min" */
export function formatMinutes(minutes: number): string {
  if (minutes < 1) return '< 1 min'
  const m = Math.round(minutes)
  const h = Math.floor(m / 60)
  const rest = m % 60
  if (!h) return `${m} min`
  return rest ? `${h} h ${rest} min` : `${h} h`
}

/** Normaliza para comparar sin tildes ni mayúsculas ("Café" ≈ "cafe"). */
export const foldText = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e))

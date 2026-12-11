import { getLocale, translateError } from '../i18n'

/** Formateadores del idioma actual: se crean de nuevo solo al cambiar de idioma. */
function localized<T>(make: (locale: string) => T): () => T {
  let locale = ''
  let value: T
  return () => {
    const current = getLocale()
    if (current !== locale) {
      locale = current
      value = make(current)
    }
    return value
  }
}

const percent = localized((l) => new Intl.NumberFormat(l, { style: 'percent', maximumFractionDigits: 0 }))
const dateFmt = localized((l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', year: 'numeric' }))
const shortDate = localized((l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short' }))
const collatorFmt = localized((l) => new Intl.Collator(l, { sensitivity: 'base', numeric: true }))

/** Redondea hacia abajo: no se muestra «100 %» hasta llegar de verdad al final. */
export const formatPercent = (fraction: number) =>
  percent().format(Math.floor(Math.max(0, Math.min(1, fraction)) * 100 + 1e-9) / 100)

export const formatDate = (ms: number) => dateFmt().format(ms)
export const formatShortDate = (date: Date | number) => shortDate().format(date)

/** Fecha con día de la semana («Mon, Dec 8»), en el idioma actual. */
const weekdayDate = localized((l) => new Intl.DateTimeFormat(l, { weekday: 'short', day: 'numeric', month: 'short' }))
export const formatWeekdayDate = (date: Date | number) => weekdayDate().format(date)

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

/** Compara textos para ordenar (sin distinguir tildes ni mayúsculas) según el idioma actual. */
export const compareText = (a: string, b: string) => collatorFmt().compare(a, b)

/** Mensaje de error para mostrar; los errores con código de Rust se traducen. */
export const errorMessage = (e: unknown) => translateError(e instanceof Error ? e.message : String(e))

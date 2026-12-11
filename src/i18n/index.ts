import { create } from 'zustand'
import { de } from './de'
import { en, type ErrorCode, type Messages } from './en'
import { es } from './es'
import { fr } from './fr'
import { it } from './it'
import { pt } from './pt'

export type { Messages }

/** Idiomas de la interfaz, con su nombre en su propio idioma (así se reconocen siempre). */
export const LOCALES = [
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
  { id: 'de', name: 'Deutsch' },
  { id: 'fr', name: 'Français' },
  { id: 'it', name: 'Italiano' },
  { id: 'pt', name: 'Português' },
] as const

export type Locale = (typeof LOCALES)[number]['id']

/** Inglés por defecto: el idioma internacional. */
export const DEFAULT_LOCALE: Locale = 'en'

const MESSAGES: Record<Locale, Messages> = { en, es, de, fr, it, pt }

export const isLocale = (value: unknown): value is Locale => LOCALES.some((l) => l.id === value)

const useLocaleStore = create<{ locale: Locale }>(() => ({ locale: DEFAULT_LOCALE }))

/** Cambia el idioma de la interfaz (lo llama el store de ajustes al cargar y al cambiarlo). */
export function setLocale(locale: Locale) {
  useLocaleStore.setState({ locale })
  if (typeof document !== 'undefined') document.documentElement.lang = locale
}

export const getLocale = (): Locale => useLocaleStore.getState().locale

/** Textos del idioma actual fuera de React (toasts, diálogos, exportaciones…). */
export const getT = (): Messages => MESSAGES[getLocale()]

/** Textos del idioma actual; el componente se repinta al cambiar de idioma. */
export const useT = (): Messages => MESSAGES[useLocaleStore((s) => s.locale)]

export const useLocale = (): Locale => useLocaleStore((s) => s.locale)

/** Nombre de un idioma (código ISO) en el idioma de la interfaz: «es» → «Spanish», «Español»… */
export function languageName(code: string, locale: Locale = getLocale()): string {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1)
  } catch {
    return code
  }
}

const ERROR_PATTERN = /^ERR:([a-z_]+)(?::([\s\S]*))?$/

/** Traduce los errores con código que devuelve Rust (`ERR:code` o `ERR:code:detalle`). */
export function translateError(message: string): string {
  const match = ERROR_PATTERN.exec(message)
  if (!match) return message
  const template = getT().errors[match[1] as ErrorCode]
  if (!template) return message
  return template.replace('{0}', match[2] ?? '')
}

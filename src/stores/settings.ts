import { create } from 'zustand'
import { loadSettings, saveSetting } from '../db/settings'
import type { HighlightColor } from '../db/types'
import type { AppTheme } from '../lib/appTheme'
import { DEFAULT_LOCALE, isLocale, setLocale, type Locale } from '../i18n'
import type { FontId, MarginId, ThemeId } from '../reader/themes'

export interface ReaderSettings {
  theme: ThemeId
  font: FontId
  fontSize: number // px
  lineHeight: number
  margin: MarginId
  justify: boolean
  hyphenate: boolean
  flow: 'paginated' | 'scrolled'
  columns: 'auto' | 'single'
}

export const DEFAULT_READER: ReaderSettings = {
  theme: 'auto',
  font: 'original',
  fontSize: 19,
  lineHeight: 1.5,
  margin: 'normal',
  justify: true,
  hyphenate: true,
  flow: 'paginated',
  columns: 'auto',
}

/** Metas diarias que se pueden elegir (minutos). */
export const GOAL_OPTIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120]

/** Meta siguiente (+1) o anterior (−1) de la lista. */
export function stepGoal(goal: number, dir: 1 | -1): number {
  const idx = GOAL_OPTIONS.findIndex((g) => g >= goal)
  return GOAL_OPTIONS[Math.max(0, Math.min(GOAL_OPTIONS.length - 1, (idx === -1 ? GOAL_OPTIONS.length - 1 : idx) + dir))]
}

export const FONT_SIZE_MIN = 12
export const FONT_SIZE_MAX = 36

export type LibrarySort = 'recent' | 'title' | 'author' | 'added'
export type LibraryView = 'grid' | 'list'

/** Catálogo OPDS añadido por el usuario (Calibre, una biblioteca…). */
export interface OpdsCatalog {
  id: string
  name: string
  url: string
}

export interface AppSettings {
  /** Idioma de la interfaz. */
  language: Locale
  reader: ReaderSettings
  dailyGoalMinutes: number
  librarySort: LibrarySort
  libraryView: LibraryView
  highlightColor: HighlightColor
  appTheme: AppTheme
  /** Idioma del filtro del catálogo ('' = todos). */
  catalogLanguage: string
  /** Libros descargados del catálogo: clave del catálogo → id del libro en la biblioteca. */
  catalogLinks: Record<string, string>
  opdsCatalogs: OpdsCatalog[]
  /** Mostrar en Discord que se está usando ReadIt. */
  discordPresence: boolean
  /** Mostrar en Discord el título del libro y el progreso (si no, solo «Leyendo un libro»). */
  discordShowBook: boolean
  /** When this computer last made a backup (ms), or null if it never did. */
  lastBackupAt: number | null
}

const DEFAULTS: AppSettings = {
  language: DEFAULT_LOCALE,
  reader: DEFAULT_READER,
  dailyGoalMinutes: 15,
  librarySort: 'recent',
  libraryView: 'grid',
  highlightColor: 'yellow',
  appTheme: 'system',
  catalogLanguage: DEFAULT_LOCALE,
  catalogLinks: {},
  opdsCatalogs: [],
  discordPresence: true,
  discordShowBook: true,
  lastBackupAt: null,
}

interface SettingsState extends AppSettings {
  loaded: boolean
  load(): Promise<void>
  setReader(patch: Partial<ReaderSettings>): void
  set<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void
}

export const useSettings = create<SettingsState>((set, get) => ({
  ...DEFAULTS,
  loaded: false,
  async load() {
    const stored = await loadSettings()
    set({
      language: isLocale(stored.language) ? stored.language : DEFAULTS.language,
      reader: { ...DEFAULT_READER, ...(stored.reader as Partial<ReaderSettings> | undefined) },
      dailyGoalMinutes: (stored.dailyGoalMinutes as number | undefined) ?? DEFAULTS.dailyGoalMinutes,
      librarySort: (stored.librarySort as LibrarySort | undefined) ?? DEFAULTS.librarySort,
      libraryView: (stored.libraryView as LibraryView | undefined) ?? DEFAULTS.libraryView,
      highlightColor: (stored.highlightColor as HighlightColor | undefined) ?? DEFAULTS.highlightColor,
      appTheme: (stored.appTheme as AppTheme | undefined) ?? DEFAULTS.appTheme,
      catalogLanguage: (stored.catalogLanguage as string | undefined) ?? DEFAULTS.catalogLanguage,
      catalogLinks: (stored.catalogLinks as Record<string, string> | undefined) ?? DEFAULTS.catalogLinks,
      opdsCatalogs: (stored.opdsCatalogs as OpdsCatalog[] | undefined) ?? DEFAULTS.opdsCatalogs,
      discordPresence: (stored.discordPresence as boolean | undefined) ?? DEFAULTS.discordPresence,
      discordShowBook: (stored.discordShowBook as boolean | undefined) ?? DEFAULTS.discordShowBook,
      lastBackupAt: (stored.lastBackupAt as number | undefined) ?? DEFAULTS.lastBackupAt,
      loaded: true,
    })
  },
  setReader(patch) {
    const reader = { ...get().reader, ...patch }
    set({ reader })
    void saveSetting('reader', reader)
  },
  set(key, value) {
    set({ [key]: value } as Partial<SettingsState>)
    void saveSetting(key, value)
  },
}))

// El idioma vive también en el módulo i18n (para usarlo fuera de React y en los tests)
useSettings.subscribe((s, prev) => {
  if (s.language !== prev.language) setLocale(s.language)
})

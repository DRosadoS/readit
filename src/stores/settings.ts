import { create } from 'zustand'
import { loadSettings, saveSetting } from '../db/settings'
import type { HighlightColor } from '../db/types'
import type { AppTheme } from '../lib/appTheme'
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
}

const DEFAULTS: AppSettings = {
  reader: DEFAULT_READER,
  dailyGoalMinutes: 15,
  librarySort: 'recent',
  libraryView: 'grid',
  highlightColor: 'yellow',
  appTheme: 'system',
  catalogLanguage: 'es',
  catalogLinks: {},
  opdsCatalogs: [],
  discordPresence: true,
  discordShowBook: true,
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

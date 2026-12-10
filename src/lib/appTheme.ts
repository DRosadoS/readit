import { getCurrentWindow } from '@tauri-apps/api/window'
import { useSyncExternalStore } from 'react'

/** Tema de la interfaz: el de Windows o uno fijo elegido en la app. */
export type AppTheme = 'system' | 'light' | 'dark'

export const APP_THEMES: { id: AppTheme; label: string }[] = [
  { id: 'system', label: 'Sistema' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
]

// Copia local para pintar el tema correcto antes de que cargue la base de datos (sin parpadeo)
const CACHE_KEY = 'readit:app-theme'

const systemQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

let current: AppTheme = 'system'
let unwatchSystem: (() => void) | null = null

function paint(dark: boolean) {
  const root = document.documentElement
  root.dataset.theme = dark ? 'dark' : 'light'
  root.style.colorScheme = dark ? 'dark' : 'light'
}

/**
 * Aplica el tema de la app: atributo `data-theme` (lo usa el CSS) y tema de la ventana
 * de Windows, para que el material Mica y los controles nativos acompañen.
 */
export function applyAppTheme(theme: AppTheme) {
  current = theme
  try {
    localStorage.setItem(CACHE_KEY, theme)
  } catch {
    /* almacenamiento no disponible: solo se pierde la caché */
  }
  unwatchSystem?.()
  unwatchSystem = null
  void getCurrentWindow()
    .setTheme(theme === 'system' ? null : theme)
    .catch(() => {})
  if (theme === 'system') {
    const mq = systemQuery()
    const onChange = () => paint(mq.matches)
    mq.addEventListener('change', onChange)
    unwatchSystem = () => mq.removeEventListener('change', onChange)
    paint(mq.matches)
  } else {
    paint(theme === 'dark')
  }
}

/** Primer pintado, antes de React: usa el último tema guardado en este equipo. */
export function applyCachedAppTheme() {
  let cached: string | null = null
  try {
    cached = localStorage.getItem(CACHE_KEY)
  } catch {
    /* ignore */
  }
  const theme: AppTheme = cached === 'light' || cached === 'dark' ? cached : 'system'
  current = theme
  paint(theme === 'system' ? systemQuery().matches : theme === 'dark')
}

export const currentAppTheme = () => current

const subscribe = (cb: () => void) => {
  const observer = new MutationObserver(cb)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

/** true si la interfaz está en oscuro (tema elegido en la app, o el de Windows con «Sistema»). */
export const useAppDark = () => useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === 'dark')

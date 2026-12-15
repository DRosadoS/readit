import { invoke } from '@tauri-apps/api/core'
import { useEffect } from 'react'
import { getT, useLocale } from '../i18n'
import { useSettings } from '../stores/settings'
import { formatPercent } from './format'

/** Lo que se ve en el perfil de Discord (lo aplica Rust: ver src-tauri/src/discord.rs). */
interface Presence {
  details: string
  state?: string
  start?: number
  largeText?: string
  /** Texto del botón «Descargar ReadIt» del perfil. */
  button?: string
}

export type Activity =
  | { kind: 'library'; section: 'library' | 'catalog' | 'stats' | 'notes'; books: number }
  | { kind: 'reading'; title: string; author: string; fraction: number; chapter?: string | null; since: number }

const appStart = Date.now()
let current: Activity | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let lastSent = ''

function toPresence(a: Activity, showBook: boolean): Presence {
  const t = getT()
  const button = t.discord.button
  if (a.kind === 'library') {
    const details = t.discord[a.section]
    return { details, state: t.common.books(a.books), start: appStart, button }
  }
  const pct = t.discord.percentRead(formatPercent(a.fraction))
  if (!showBook) return { details: t.discord.readingABook, state: pct, start: a.since, button }
  return {
    details: a.title,
    state: a.author ? `${a.author} · ${pct}` : pct,
    start: a.since,
    largeText: a.chapter ? `${a.title} — ${a.chapter}` : a.title,
    button,
  }
}

function flush() {
  const { discordPresence, discordShowBook } = useSettings.getState()
  const presence = discordPresence && current ? toPresence(current, discordShowBook) : null
  const key = JSON.stringify(presence)
  if (key === lastSent) return
  lastSent = key
  void invoke('discord_set_presence', { presence }).catch(() => {})
}

/** Programa el cambio (agrupa los cambios seguidos al pasar páginas). */
function schedule() {
  clearTimeout(timer)
  timer = setTimeout(flush, 1500)
}

// Activar o desactivar en el menú se aplica al momento
useSettings.subscribe((s, prev) => {
  if (s.discordPresence !== prev.discordPresence || s.discordShowBook !== prev.discordShowBook) schedule()
})

/** Declara la actividad de la pantalla actual mientras está montada. */
export function useDiscordActivity(activity: Activity | null) {
  // El idioma forma parte de la clave: al cambiarlo se vuelve a mandar la actividad traducida
  const key = JSON.stringify(activity) + useLocale()
  useEffect(() => {
    current = activity
    schedule()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

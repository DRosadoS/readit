import { relaunch } from '@tauri-apps/plugin-process'
import { check, type Update } from '@tauri-apps/plugin-updater'
import { create } from 'zustand'
import { errorMessage } from '../lib/format'

type Status =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'available'; update: Update }
  | { kind: 'downloading'; update: Update; progress: number | null }
  | { kind: 'installing'; update: Update }
  | { kind: 'error'; update: Update | null; message: string }
  | { kind: 'uptodate' }

interface UpdateState {
  status: Status
  /** El usuario pulsó «Más tarde» para esta versión: no se vuelve a mostrar hasta reiniciar. */
  dismissed: string | null
  check(manual?: boolean): Promise<void>
  install(): Promise<void>
  dismiss(): void
}

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000

export const useUpdate = create<UpdateState>((set, get) => ({
  status: { kind: 'idle' },
  dismissed: null,

  async check(manual = false) {
    const { status } = get()
    if (status.kind === 'checking' || status.kind === 'downloading' || status.kind === 'installing') return
    set({ status: { kind: 'checking' } })
    try {
      const update = await check()
      if (update) set({ status: { kind: 'available', update }, dismissed: manual ? null : get().dismissed })
      else set({ status: { kind: 'uptodate' } })
    } catch (e) {
      // Sin conexión o servidor caído: en la comprobación automática no se molesta al usuario
      set({ status: manual ? { kind: 'error', update: null, message: errorMessage(e) } : { kind: 'idle' } })
    }
  },

  async install() {
    const { status } = get()
    if (status.kind !== 'available' && status.kind !== 'error') return
    const update = status.update
    if (!update) return
    let total = 0
    let done = 0
    set({ status: { kind: 'downloading', update, progress: null } })
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') total = event.data.contentLength ?? 0
        else if (event.event === 'Progress') {
          done += event.data.chunkLength
          set({ status: { kind: 'downloading', update, progress: total ? done / total : null } })
        } else if (event.event === 'Finished') set({ status: { kind: 'installing', update } })
      })
      // En Windows el instalador cierra y vuelve a abrir la app; en el resto, reiniciamos nosotros
      await relaunch()
    } catch (e) {
      set({ status: { kind: 'error', update, message: errorMessage(e) } })
    }
  },

  dismiss() {
    const { status } = get()
    if (status.kind === 'available' || status.kind === 'error') set({ dismissed: status.update?.version ?? null, status: { kind: 'idle' } })
  },
}))

let started = false

/** Comprueba al arrancar (con unos segundos de margen) y cada 6 horas. Solo en la app compilada. */
export function startUpdateChecks() {
  if (started || import.meta.env.DEV) return
  started = true
  const run = () => void useUpdate.getState().check()
  setTimeout(run, 5000)
  setInterval(run, CHECK_EVERY_MS)
}

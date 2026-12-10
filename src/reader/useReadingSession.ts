import { useCallback, useEffect, useRef } from 'react'
import { createSession, updateSession } from '../db/sessions'

/** Sin interacción durante este tiempo, se deja de contar (el lector se ha ido). */
const IDLE_MS = 3 * 60 * 1000
const FLUSH_EVERY_S = 30

/**
 * Cuenta los segundos de lectura activa: ventana visible y con el foco, y con
 * alguna interacción reciente. Guarda la sesión cada 30 s y al salir del libro.
 */
export function useReadingSession(bookId: string | undefined, getFraction: () => number | null) {
  const lastActivity = useRef(Date.now())
  const fractionRef = useRef(getFraction)
  fractionRef.current = getFraction

  const touch = useCallback(() => {
    lastActivity.current = Date.now()
  }, [])

  useEffect(() => {
    if (!bookId) return
    const s = {
      id: null as string | null,
      startedAt: Date.now(),
      seconds: 0,
      startFraction: null as number | null,
    }
    lastActivity.current = Date.now()
    let queue = Promise.resolve()

    const flush = () => {
      queue = queue
        .then(async () => {
          if (!s.seconds) return
          const fraction = fractionRef.current()
          s.startFraction ??= fraction
          if (!s.id) s.id = await createSession(bookId, s.startedAt, s.seconds, s.startFraction, fraction)
          else await updateSession(s.id, s.seconds, fraction)
        })
        .catch((e) => console.error('No se pudo guardar la sesión de lectura', e))
    }

    const tick = setInterval(() => {
      if (s.startFraction === null) s.startFraction = fractionRef.current()
      const active =
        document.visibilityState === 'visible' && document.hasFocus() && Date.now() - lastActivity.current < IDLE_MS
      if (!active) return
      s.seconds++
      if (s.seconds % FLUSH_EVERY_S === 0) flush()
    }, 1000)

    const onActivity = () => (lastActivity.current = Date.now())
    window.addEventListener('pointermove', onActivity)
    window.addEventListener('keydown', onActivity)
    return () => {
      clearInterval(tick)
      window.removeEventListener('pointermove', onActivity)
      window.removeEventListener('keydown', onActivity)
      flush()
    }
  }, [bookId])

  return { touch }
}

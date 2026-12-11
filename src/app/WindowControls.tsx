import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useState } from 'react'
import { useT } from '../i18n'

/** Botones de ventana con el estilo de Windows 11 (la ventana no tiene decoraciones nativas). */
export function WindowControls({ className = '' }: { className?: string }) {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    const win = getCurrentWindow()
    let unlisten: (() => void) | undefined
    let disposed = false
    const sync = () => win.isMaximized().then((m) => !disposed && setMaximized(m))
    void sync()
    void win.onResized(sync).then((fn) => (disposed ? fn() : (unlisten = fn)))
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])

  const t = useT()
  const win = getCurrentWindow()
  return (
    <div className={`flex h-9 shrink-0 ${className}`}>
      <button className="caption-btn" aria-label={t.window.minimize} onClick={() => win.minimize()}>
        {''}
      </button>
      <button
        className="caption-btn"
        aria-label={maximized ? t.window.restore : t.window.maximize}
        onClick={() => win.toggleMaximize()}
      >
        {maximized ? '' : ''}
      </button>
      <button className="caption-btn close" aria-label={t.common.close} onClick={() => win.close()}>
        {''}
      </button>
    </div>
  )
}

import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useState } from 'react'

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

  const win = getCurrentWindow()
  return (
    <div className={`flex h-9 shrink-0 ${className}`}>
      <button className="caption-btn" aria-label="Minimizar" onClick={() => win.minimize()}>
        {''}
      </button>
      <button
        className="caption-btn"
        aria-label={maximized ? 'Restaurar' : 'Maximizar'}
        onClick={() => win.toggleMaximize()}
      >
        {maximized ? '' : ''}
      </button>
      <button className="caption-btn close" aria-label="Cerrar" onClick={() => win.close()}>
        {''}
      </button>
    </div>
  )
}

import { Download, LoaderCircle, RefreshCw, Sparkles, X } from 'lucide-react'
import { useUpdate } from '../stores/update'

/** Tarjeta de «Nueva versión disponible» en la esquina inferior izquierda de la biblioteca. */
export function UpdateBanner() {
  const status = useUpdate((s) => s.status)
  const dismissed = useUpdate((s) => s.dismissed)
  const { install, dismiss } = useUpdate.getState()

  if (status.kind === 'available' && status.update.version === dismissed) return null
  if (status.kind !== 'available' && status.kind !== 'downloading' && status.kind !== 'installing' && !(status.kind === 'error' && status.update))
    return null

  const update = status.update!
  const notes = update.body?.trim()

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 w-[320px] overflow-hidden rounded-xl border border-line bg-elevated shadow-pop"
      style={{ animation: 'pop-in 160ms ease-out' }}
    >
      <div className="h-1" style={{ backgroundImage: 'var(--gradient-primary)' }} />
      <div className="p-4">
        <div className="flex items-start gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
            <Sparkles size={16} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-fg">Nueva versión de ReadIt</p>
            <p className="text-[12px] text-muted">Versión {update.version} disponible</p>
          </div>
          {(status.kind === 'available' || status.kind === 'error') && (
            <button className="icon-btn -mt-1 -mr-1 size-7" aria-label="Más tarde" onClick={dismiss}>
              <X size={14} />
            </button>
          )}
        </div>

        {notes && status.kind === 'available' && (
          <p className="mt-3 line-clamp-4 text-[12px] leading-relaxed whitespace-pre-line text-muted">{notes}</p>
        )}

        {status.kind === 'error' && <p className="mt-3 text-[12px] text-danger">No se pudo actualizar: {status.message}</p>}

        {status.kind === 'downloading' && (
          <div className="mt-3">
            <div className="h-1.5 overflow-hidden rounded-full bg-hover">
              <div
                className="h-full rounded-full bg-accent transition-[width]"
                style={{ width: `${Math.round((status.progress ?? 0.05) * 100)}%`, backgroundImage: 'var(--gradient-primary)' }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-subtle">
              Descargando… {status.progress !== null ? `${Math.round(status.progress * 100)} %` : ''}
            </p>
          </div>
        )}

        {status.kind === 'installing' && (
          <p className="mt-3 flex items-center gap-2 text-[12px] text-muted">
            <LoaderCircle size={14} className="animate-spin" /> Instalando… ReadIt se reiniciará solo.
          </p>
        )}

        {(status.kind === 'available' || status.kind === 'error') && (
          <div className="mt-4 flex justify-end gap-2">
            <button className="btn" onClick={dismiss}>
              Más tarde
            </button>
            <button className="btn-accent" onClick={() => void install()}>
              {status.kind === 'error' ? <RefreshCw size={14} /> : <Download size={14} />}
              {status.kind === 'error' ? 'Reintentar' : 'Actualizar'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

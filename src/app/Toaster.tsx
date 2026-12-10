import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { useToasts } from '../stores/toasts'

const ICONS = { info: Info, success: CircleCheck, error: CircleAlert }

export function Toaster() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed right-5 bottom-5 z-[100] flex w-[340px] flex-col gap-2">
      {toasts.map((t) => {
        const Icon = ICONS[t.kind]
        return (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-line bg-elevated px-3.5 py-3 text-[13px] shadow-pop"
            style={{ animation: 'slide-in-right 160ms ease-out' }}
          >
            <Icon
              size={16}
              className={`mt-px shrink-0 ${t.kind === 'error' ? 'text-danger' : t.kind === 'success' ? 'text-accent-text' : 'text-muted'}`}
            />
            <p className="flex-1 leading-snug">{t.message}</p>
            <button className="-m-1 rounded p-1 text-muted hover:bg-hover" aria-label="Cerrar" onClick={() => dismiss(t.id)}>
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

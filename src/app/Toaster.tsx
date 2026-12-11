import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { useT } from '../i18n'
import { useToasts } from '../stores/toasts'

const ICONS = { info: Info, success: CircleCheck, error: CircleAlert }

export function Toaster() {
  const { toasts, dismiss } = useToasts()
  const t = useT()
  return (
    <div className="pointer-events-none fixed right-5 bottom-5 z-[100] flex w-[340px] flex-col gap-2">
      {toasts.map((item) => {
        const Icon = ICONS[item.kind]
        return (
          <div
            key={item.id}
            role="status"
            className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-line bg-elevated px-3.5 py-3 text-[13px] shadow-pop"
            style={{ animation: 'slide-in-right 160ms ease-out' }}
          >
            <Icon
              size={16}
              className={`mt-px shrink-0 ${item.kind === 'error' ? 'text-danger' : item.kind === 'success' ? 'text-accent-text' : 'text-muted'}`}
            />
            <p className="flex-1 leading-snug">{item.message}</p>
            <button className="-m-1 rounded p-1 text-muted hover:bg-hover" aria-label={t.common.close} onClick={() => dismiss(item.id)}>
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}

import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useT } from '../i18n'

/** Panel lateral del lector (índice, búsqueda, notas) con los colores del tema del libro. */
export function SidePanel({
  side,
  title,
  onClose,
  actions,
  children,
}: {
  side: 'left' | 'right'
  title: string
  onClose(): void
  actions?: ReactNode
  children: ReactNode
}) {
  const t = useT()
  return (
    <aside
      className={`absolute top-12 bottom-3 z-20 flex w-[360px] max-w-[calc(100%-24px)] flex-col overflow-hidden rounded-xl border border-(--r-line) bg-(--r-panel) shadow-pop ${
        side === 'left' ? 'left-3' : 'right-3'
      }`}
      style={{ animation: `${side === 'left' ? 'slide-in-left' : 'slide-in-right'} 160ms ease-out` }}
    >
      <header className="flex h-12 shrink-0 items-center gap-1 border-b border-(--r-line) pr-2 pl-4">
        <h2 className="flex-1 text-[14px] font-semibold">{title}</h2>
        {actions}
        <button className="r-btn" onClick={onClose} aria-label={t.common.close}>
          <X size={16} />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </aside>
  )
}

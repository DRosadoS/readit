import { Copy, MessageSquareText, Search, Trash2, Underline } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { HighlightColor, HighlightStyle } from '../db/types'
import { HIGHLIGHT_COLORS } from './themes'

/**
 * Barra flotante sobre una selección de texto (para subrayar) o sobre un
 * subrayado existente (para cambiar color, nota o borrarlo).
 */
export function SelectionMenu({
  rect,
  color,
  style,
  hasNote,
  onColor,
  onToggleUnderline,
  onNote,
  onCopy,
  onSearch,
  onDelete,
}: {
  rect: DOMRect
  color?: HighlightColor | null
  style?: HighlightStyle | null
  hasNote?: boolean
  onColor(c: HighlightColor): void
  onToggleUnderline(): void
  onNote(): void
  onCopy(): void
  onSearch?(): void
  onDelete?(): void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + rect.width / 2 - width / 2))
    const above = rect.top - height - 10
    const top = above > 56 ? above : Math.min(window.innerHeight - height - 8, rect.bottom + 10)
    setPos({ left, top })
  }, [rect])

  const btn = 'flex size-8 items-center justify-center rounded-md text-white/85 hover:bg-white/15 hover:text-white'

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Opciones de selección"
      className="fixed z-30 flex items-center gap-0.5 rounded-xl bg-[#111827] p-1 shadow-pop ring-1 ring-[#1f2937]"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999, animation: 'pop-in 120ms ease-out' }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex items-center gap-1 px-1.5">
        {(Object.entries(HIGHLIGHT_COLORS) as [HighlightColor, (typeof HIGHLIGHT_COLORS)[HighlightColor]][]).map(([id, c]) => (
          <button
            key={id}
            aria-label={c.label}
            title={c.label}
            onClick={() => onColor(id)}
            className={`size-5 rounded-full transition-transform hover:scale-110 ${color === id ? 'ring-2 ring-white ring-offset-2 ring-offset-[#111827]' : ''}`}
            style={{ background: c.hex }}
          />
        ))}
      </div>
      <span className="mx-1 h-5 w-px bg-white/15" />
      <button className={`${btn} ${style === 'underline' ? 'bg-white/15 text-white' : ''}`} title="Subrayar con línea" onClick={onToggleUnderline}>
        <Underline size={16} />
      </button>
      <button className={btn} title={hasNote ? 'Editar nota' : 'Añadir nota'} onClick={onNote}>
        <MessageSquareText size={16} />
      </button>
      <button className={btn} title="Copiar" onClick={onCopy}>
        <Copy size={15} />
      </button>
      {onSearch && (
        <button className={btn} title="Buscar en el libro" onClick={onSearch}>
          <Search size={15} />
        </button>
      )}
      {onDelete && (
        <button className={`${btn} hover:text-[#ff8a80]`} title="Eliminar subrayado" onClick={onDelete}>
          <Trash2 size={15} />
        </button>
      )}
    </div>
  )
}

import type { TocItem } from 'foliate-js/view.js'
import { useEffect, useRef } from 'react'
import { useT } from '../i18n'
import { SidePanel } from './SidePanel'

function TocList({
  items,
  depth,
  currentHref,
  onSelect,
}: {
  items: TocItem[]
  depth: number
  currentHref: string | undefined
  onSelect(href: string): void
}) {
  const t = useT()
  return (
    <ul>
      {items.map((item, i) => {
        const current = !!currentHref && item.href === currentHref
        return (
          <li key={`${item.href}-${i}`}>
            <button
              data-current={current || undefined}
              className={`block w-full truncate rounded-md py-2 pr-3 text-left text-[13px] transition-colors hover:bg-(--r-hover) ${
                current ? 'bg-(--r-hover) font-semibold text-accent-text' : depth ? 'text-(--r-muted)' : ''
              }`}
              style={{ paddingLeft: 12 + depth * 16 }}
              title={item.label}
              onClick={() => item.href && onSelect(item.href)}
            >
              {item.label?.trim() || t.common.untitled}
            </button>
            {item.subitems?.length ? (
              <TocList items={item.subitems} depth={depth + 1} currentHref={currentHref} onSelect={onSelect} />
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

export function TocPanel({
  toc,
  currentHref,
  title,
  author,
  onSelect,
  onClose,
}: {
  toc: TocItem[]
  currentHref: string | undefined
  title: string
  author: string
  onSelect(href: string): void
  onClose(): void
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const t = useT()
  useEffect(() => {
    listRef.current?.querySelector('[data-current]')?.scrollIntoView({ block: 'center' })
  }, [])

  return (
    <>
      {/* Fondo para cerrar al hacer clic fuera */}
      <div className="absolute inset-0 z-10" onClick={onClose} />
      <SidePanel side="left" title={t.reader.toc} onClose={onClose}>
        <div className="border-b border-(--r-line) px-4 py-3">
          <div className="line-clamp-2 font-serif text-[15px] leading-snug font-semibold">{title}</div>
          {author && <div className="mt-0.5 truncate text-[12px] text-(--r-muted)">{author}</div>}
        </div>
        <div ref={listRef} className="p-2">
          {toc.length ? (
            <TocList items={toc} depth={0} currentHref={currentHref} onSelect={onSelect} />
          ) : (
            <p className="p-4 text-center text-[13px] text-(--r-muted)">{t.reader.noToc}</p>
          )}
        </div>
      </SidePanel>
    </>
  )
}

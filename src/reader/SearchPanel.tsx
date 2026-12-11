import { LoaderCircle, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import type { ReaderController, SearchGroup } from './controller'
import { SidePanel } from './SidePanel'

export function SearchPanel({
  controller,
  initialQuery,
  onClose,
}: {
  controller: ReaderController | null
  initialQuery: string
  onClose(): void
}) {
  const [query, setQuery] = useState(initialQuery)
  const [groups, setGroups] = useState<SearchGroup[]>([])
  const [progress, setProgress] = useState<number | null>(null)
  const [searched, setSearched] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const t = useT()
  const token = useRef({ cancelled: false })

  const run = async (q: string) => {
    token.current.cancelled = true
    const t = { cancelled: false }
    token.current = t
    controller?.clearSearch()
    setGroups([])
    setSelected(null)
    const trimmed = q.trim()
    setSearched(trimmed)
    if (trimmed.length < 2 || !controller) {
      setProgress(null)
      return
    }
    setProgress(0)
    try {
      await controller.search(
        trimmed,
        t,
        (g) => !t.cancelled && setGroups((prev) => [...prev, g]),
        (p) => !t.cancelled && setProgress(p),
      )
    } finally {
      if (!t.cancelled) setProgress(null)
    }
  }

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
    if (initialQuery) void run(initialQuery)
    return () => {
      token.current.cancelled = true
      controller?.clearSearch()
    }
    // Solo al abrir el panel
  }, [])

  const total = groups.reduce((n, g) => n + g.subitems.length, 0)

  return (
    <SidePanel side="right" title={t.search.title} onClose={onClose}>
      <div className="sticky top-0 z-10 border-b border-(--r-line) bg-(--r-panel) p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void run(query)
          }}
          className="relative"
        >
          <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-(--r-muted)" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation()
                onClose()
              }
            }}
            placeholder={t.search.placeholder}
            className="h-9 w-full rounded-lg border border-(--r-line) bg-(--r-bg) pr-3 pl-8 text-[13px] text-(--r-fg) outline-none placeholder:text-(--r-faint) focus:border-accent"
          />
        </form>
        <div className="mt-2 flex h-4 items-center gap-2 text-[12px] text-(--r-muted)">
          {progress !== null ? (
            <>
              <LoaderCircle size={12} className="animate-spin" /> {t.common.searching} {Math.round(progress * 100)} %
            </>
          ) : searched.length >= 2 ? (
            t.search.results(total)
          ) : null}
        </div>
      </div>

      <div className="p-2">
        {groups.map((g, gi) => (
          <section key={gi} className="mb-2">
            <h3 className="truncate px-2 py-1.5 text-[11px] font-semibold tracking-wide text-(--r-muted) uppercase">
              {g.label || t.common.noChapter}
            </h3>
            {g.subitems.map((r) => (
              <button
                key={r.cfi}
                onClick={() => {
                  setSelected(r.cfi)
                  void controller?.goTo(r.cfi)
                }}
                className={`block w-full rounded-md px-2 py-2 text-left text-[13px] leading-snug transition-colors hover:bg-(--r-hover) ${
                  selected === r.cfi ? 'bg-(--r-hover)' : ''
                }`}
              >
                <span className="text-(--r-muted)">…{r.excerpt.pre}</span>
                <mark className="rounded-sm bg-accent/30 px-0.5 text-(--r-fg)">{r.excerpt.match}</mark>
                <span className="text-(--r-muted)">{r.excerpt.post}…</span>
              </button>
            ))}
          </section>
        ))}
        {progress === null && searched.length >= 2 && total === 0 && (
          <p className="p-6 text-center text-[13px] text-(--r-muted)">{t.search.notFound(searched)}</p>
        )}
      </div>
    </SidePanel>
  )
}

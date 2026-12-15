import { openUrl } from '@tauri-apps/plugin-opener'
import { ExternalLink, LoaderCircle, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { errorMessage } from '../lib/format'
import { cleanTerm, lookUp, wiktionaryUrl, type DictionaryResult } from './wiktionary'

type State = { kind: 'loading' } | { kind: 'done'; result: DictionaryResult | null } | { kind: 'error'; message: string }

const WIDTH = 360

/** Card with the definition of the selected word, next to it. */
export function DictionaryPopover({
  text,
  language,
  rect,
  onClose,
}: {
  text: string
  language: string | null
  rect: DOMRect
  onClose(): void
}) {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const [term, setTerm] = useState(() => cleanTerm(text))
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [top, setTop] = useState<number | null>(null)
  const width = Math.min(WIDTH, window.innerWidth - 32)
  const left = Math.max(16, Math.min(window.innerWidth - width - 16, rect.left + rect.width / 2 - width / 2))

  useEffect(() => {
    let cancelled = false
    setState({ kind: 'loading' })
    lookUp(term, language)
      .then((result) => !cancelled && setState({ kind: 'done', result }))
      .catch((e) => !cancelled && setState({ kind: 'error', message: errorMessage(e) }))
    return () => {
      cancelled = true
    }
  }, [term, language])

  // Below the word, or above it when there is no room
  useLayoutEffect(() => {
    const height = ref.current?.offsetHeight ?? 0
    const below = rect.bottom + 10
    setTop(below + height <= window.innerHeight - 16 ? below : Math.max(16, rect.top - height - 10))
  }, [rect, state])

  const result = state.kind === 'done' ? state.result : null

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={t.dictionary.title}
      className="fixed z-30 flex max-h-80 flex-col overflow-hidden rounded-xl border border-(--r-line) bg-(--r-panel) text-(--r-fg) shadow-pop"
      style={{ left, width, top: top ?? -9999, animation: 'pop-in 120ms ease-out' }}
    >
      <div className="flex items-center gap-2 py-2 pr-2 pl-4">
        <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">
          {result?.word ?? term}
          {result && <span className="ml-2 text-[12px] font-normal text-(--r-muted)">{result.language}</span>}
        </p>
        <button className="r-btn size-7" aria-label={t.common.close} onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 text-[13px] leading-relaxed select-text">
        {state.kind === 'loading' && <LoaderCircle size={18} className="my-3 animate-spin text-(--r-muted)" />}
        {state.kind === 'error' && <p className="text-(--r-muted)">{state.message}</p>}
        {state.kind === 'done' && !result && <p className="text-(--r-muted)">{t.dictionary.notFound(term)}</p>}
        {result?.entries.map((entry, i) => (
          <section key={i} className="mb-3 last:mb-0">
            <h3 className="mb-1 text-[12px] font-medium text-accent-text">{entry.partOfSpeech}</h3>
            <ol className="list-decimal space-y-1 pl-5">
              {entry.senses.map((sense, j) => (
                <li key={j}>
                  {sense.definition}
                  {sense.example && <p className="text-(--r-muted) italic">{sense.example}</p>}
                  {sense.lemma && sense.lemma !== term && (
                    <button className="block text-accent-text hover:underline" onClick={() => setTerm(sense.lemma!)}>
                      {t.dictionary.lookUpWord(sense.lemma)}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      {result && (
        <button
          className="flex items-center gap-1.5 border-t border-(--r-line) px-4 py-2 text-left text-[11px] text-(--r-muted) hover:text-(--r-fg)"
          onClick={() => void openUrl(wiktionaryUrl(result.word)).catch(() => {})}
        >
          Wiktionary · CC BY-SA <ExternalLink size={11} />
        </button>
      )}
    </div>
  )
}

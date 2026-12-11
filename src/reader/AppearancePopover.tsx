import { Check, Minus, Plus, Type } from 'lucide-react'
import { Popover } from 'radix-ui'
import type { ReactNode } from 'react'
import { Switch } from '../app/controls'
import { useT } from '../i18n'
import { FONT_SIZE_MAX, FONT_SIZE_MIN, useSettings, type ReaderSettings } from '../stores/settings'
import { FONTS, LINE_HEIGHTS, MARGINS, THEMES, type FontId, type MarginId, type ThemeId } from './themes'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold tracking-wide text-subtle uppercase">{label}</div>
      {children}
    </div>
  )
}

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange(v: T): void
  disabled?: boolean
}) {
  return (
    <div className={`segmented ${disabled ? 'pointer-events-none opacity-40' : ''}`}>
      {options.map((o) => (
        <button key={String(o.value)} data-active={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

function SwitchRow({ checked, onChange, label }: { checked: boolean; onChange(v: boolean): void; label: string }) {
  return (
    <div className="flex items-center justify-between py-1 text-[13px]">
      {label}
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  )
}

const THEME_OPTIONS: { id: ThemeId; bg: string; fg: string }[] = [
  { id: 'auto', bg: 'linear-gradient(135deg, #fff 50%, #111827 50%)', fg: '#888' },
  ...(Object.entries(THEMES) as [Exclude<ThemeId, 'auto'>, (typeof THEMES)['light']][]).map(([id, theme]) => ({
    id,
    bg: theme.bg,
    fg: theme.fg,
  })),
]

export function AppearancePopover({
  open,
  onOpenChange,
  fixedLayout,
}: {
  open: boolean
  onOpenChange(open: boolean): void
  fixedLayout: boolean
}) {
  const s = useSettings((st) => st.reader)
  const setReader = useSettings((st) => st.setReader)
  const set = <K extends keyof ReaderSettings>(key: K, value: ReaderSettings[K]) => setReader({ [key]: value })
  const t = useT()
  const a = t.appearance

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button className="r-btn" data-active={open} aria-label={a.title} title={a.title}>
          <Type size={17} />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="menu z-50 max-h-[calc(100vh-80px)] w-[320px] space-y-4 overflow-y-auto p-4"
        >
          <Row label={a.theme}>
            <div className="flex justify-between">
              {THEME_OPTIONS.map((opt) => (
                <button key={opt.id} className="flex flex-col items-center gap-1" onClick={() => set('theme', opt.id)}>
                  <span
                    className={`flex size-10 items-center justify-center rounded-full border text-[13px] font-semibold ${
                      s.theme === opt.id ? 'border-accent ring-2 ring-accent' : 'border-line-strong'
                    }`}
                    style={{ background: opt.bg, color: opt.fg }}
                  >
                    {opt.id === 'auto' ? '' : 'Aa'}
                  </span>
                  <span className={`text-[11px] ${s.theme === opt.id ? 'font-semibold text-fg' : 'text-muted'}`}>{a.themes[opt.id]}</span>
                </button>
              ))}
            </div>
          </Row>

          {!fixedLayout && (
            <>
              <Row label={a.fontSize}>
                <div className="flex items-center gap-2">
                  <button
                    className="btn size-9 px-0"
                    aria-label={a.decrease}
                    disabled={s.fontSize <= FONT_SIZE_MIN}
                    onClick={() => set('fontSize', Math.max(FONT_SIZE_MIN, s.fontSize - 1))}
                  >
                    <Minus size={14} />
                  </button>
                  <div className="flex flex-1 items-baseline justify-center gap-1">
                    <span className="font-serif text-[20px] font-semibold tabular-nums">{s.fontSize}</span>
                    <span className="text-[12px] text-muted">px</span>
                  </div>
                  <button
                    className="btn size-9 px-0"
                    aria-label={a.increase}
                    disabled={s.fontSize >= FONT_SIZE_MAX}
                    onClick={() => set('fontSize', Math.min(FONT_SIZE_MAX, s.fontSize + 1))}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </Row>

              <Row label={a.font}>
                <div className="grid grid-cols-2 gap-1">
                  {(Object.entries(FONTS) as [FontId, (typeof FONTS)[FontId]][]).map(([id, f]) => (
                    <button
                      key={id}
                      onClick={() => set('font', id)}
                      className={`flex h-9 items-center justify-between rounded-md px-3 text-[14px] transition-colors ${
                        s.font === id ? 'bg-accent-soft text-fg' : 'hover:bg-hover'
                      }`}
                      style={{ fontFamily: f.preview ?? f.family ?? undefined }}
                    >
                      {f.label ?? a.fontOriginal}
                      {s.font === id && <Check size={14} className="text-accent-text" />}
                    </button>
                  ))}
                </div>
              </Row>

              <Row label={a.lineHeight}>
                <Segmented
                  value={s.lineHeight}
                  options={LINE_HEIGHTS.map((l) => ({ value: l.value, label: a.lineHeights[l.id] }))}
                  onChange={(v) => set('lineHeight', v)}
                />
              </Row>

              <Row label={a.margins}>
                <Segmented
                  value={s.margin}
                  options={(Object.keys(MARGINS) as MarginId[]).map((id) => ({ value: id, label: a.marginSizes[id] }))}
                  onChange={(v) => set('margin', v)}
                />
              </Row>

              <Row label={a.layout}>
                <div className="space-y-1.5">
                  <Segmented
                    value={s.flow}
                    options={[
                      { value: 'paginated', label: a.paginated },
                      { value: 'scrolled', label: a.scrolled },
                    ]}
                    onChange={(v) => set('flow', v)}
                  />
                  <Segmented
                    value={s.columns}
                    disabled={s.flow === 'scrolled'}
                    options={[
                      { value: 'auto', label: a.twoColumns },
                      { value: 'single', label: a.oneColumn },
                    ]}
                    onChange={(v) => set('columns', v)}
                  />
                </div>
              </Row>

              <div className="border-t border-line pt-2">
                <SwitchRow label={a.justify} checked={s.justify} onChange={(v) => set('justify', v)} />
                <SwitchRow label={a.hyphenate} checked={s.hyphenate} onChange={(v) => set('hyphenate', v)} />
              </div>
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

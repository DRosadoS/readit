import { getVersion } from '@tauri-apps/api/app'
import { Check, Minus, Plus, RefreshCw } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { APP_THEME_ICONS } from '../app/ThemeMenu'
import { Switch } from '../app/controls'
import { reload as reloadCatalog, useCatalog } from '../catalog/store'
import { languageName, LOCALES, useT, type Locale } from '../i18n'
import { APP_THEMES } from '../lib/appTheme'
import { GOAL_OPTIONS, stepGoal, useSettings } from '../stores/settings'
import { useUpdate } from '../stores/update'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-elevated/70">
      <h2 className="px-5 pt-4 pb-1 text-[14px] font-semibold">{title}</h2>
      <div className="divide-y divide-line">{children}</div>
    </section>
  )
}

/** Fila de ajuste: texto a la izquierda y el control a la derecha (o debajo, si `wide`). */
function Row({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`px-5 py-3.5 ${wide ? 'space-y-3' : 'flex items-center justify-between gap-6'}`}>
      <div className="min-w-0">
        <div className="text-[13px]">{label}</div>
        {hint && <p className="mt-0.5 text-[12px] leading-snug text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

/** Cambia el idioma de la app. Si el catálogo filtraba por el idioma anterior, lo acompaña. */
function changeLanguage(next: Locale) {
  const { language, catalogLanguage, set } = useSettings.getState()
  if (next === language) return
  set('language', next)
  if (catalogLanguage === language) {
    set('catalogLanguage', next)
    if (useCatalog.getState().stack.length) void reloadCatalog()
  }
}

function LanguagePicker() {
  const t = useT()
  const language = useSettings((s) => s.language)
  return (
    <div role="radiogroup" aria-label={t.settings.language} className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
      {LOCALES.map(({ id, name }) => {
        const active = id === language
        const translated = languageName(id, language)
        return (
          <button
            key={id}
            role="radio"
            aria-checked={active}
            lang={id}
            onClick={() => changeLanguage(id)}
            className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
              active ? 'border-accent bg-selected' : 'border-line hover:bg-hover'
            }`}
          >
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-[13px] ${active ? 'font-semibold' : 'font-medium'}`}>{name}</span>
              {translated.toLowerCase() !== name.toLowerCase() && (
                <span className="block truncate text-[11px] text-subtle" lang={language}>
                  {translated}
                </span>
              )}
            </span>
            {active && <Check size={15} className="shrink-0 text-accent-text" />}
          </button>
        )
      })}
    </div>
  )
}

function UpdateRow() {
  const t = useT()
  const status = useUpdate((s) => s.status)
  const [version, setVersion] = useState('')
  useEffect(() => {
    void getVersion()
      .then(setVersion)
      .catch(() => {})
  }, [])
  const text =
    status.kind === 'checking'
      ? t.update.checking
      : status.kind === 'uptodate'
        ? t.update.upToDate
        : status.kind === 'error' && !status.update
          ? t.update.offline
          : undefined
  return (
    <Row label={t.settings.version(version)} hint={text}>
      <button className="btn shrink-0" disabled={status.kind === 'checking'} onClick={() => void useUpdate.getState().check(true)}>
        <RefreshCw size={14} className={status.kind === 'checking' ? 'animate-spin' : ''} />
        {t.update.check}
      </button>
    </Row>
  )
}

export function SettingsView() {
  const t = useT()
  const appTheme = useSettings((s) => s.appTheme)
  const goal = useSettings((s) => s.dailyGoalMinutes)
  const discordPresence = useSettings((s) => s.discordPresence)
  const discordShowBook = useSettings((s) => s.discordShowBook)
  const { set } = useSettings.getState()

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="px-8 pt-7 pb-6">
        <h1 className="font-display text-[28px] leading-tight font-semibold">{t.settings.title}</h1>
        <p className="mt-0.5 text-[13px] text-muted">{t.settings.subtitle}</p>
      </div>

      <div className="max-w-3xl space-y-4 px-8 pb-10">
        <Section title={t.settings.language}>
          <div className="space-y-3 px-5 pt-1 pb-4">
            <p className="text-[12px] leading-snug text-muted">{t.settings.languageHint}</p>
            <LanguagePicker />
          </div>
        </Section>

        <Section title={t.settings.appearance}>
          <Row label={t.settings.appTheme} hint={t.settings.appThemeHint} wide>
            <div className="segmented max-w-sm">
              {APP_THEMES.map((id) => {
                const Icon = APP_THEME_ICONS[id]
                return (
                  <button key={id} data-active={appTheme === id} onClick={() => set('appTheme', id)}>
                    <Icon size={14} /> {t.appThemes[id]}
                  </button>
                )
              })}
            </div>
          </Row>
        </Section>

        <Section title={t.settings.reading}>
          <Row label={t.settings.dailyGoal} hint={t.settings.dailyGoalHint}>
            <div className="flex shrink-0 items-center gap-2">
              <button
                className="btn size-8 px-0"
                aria-label={t.stats.decreaseGoal}
                onClick={() => set('dailyGoalMinutes', stepGoal(goal, -1))}
                disabled={goal <= GOAL_OPTIONS[0]}
              >
                <Minus size={14} />
              </button>
              <span className="w-16 text-center text-[13px] font-semibold tabular-nums">{goal} min</span>
              <button
                className="btn size-8 px-0"
                aria-label={t.stats.increaseGoal}
                onClick={() => set('dailyGoalMinutes', stepGoal(goal, 1))}
                disabled={goal >= GOAL_OPTIONS[GOAL_OPTIONS.length - 1]}
              >
                <Plus size={14} />
              </button>
            </div>
          </Row>
        </Section>

        <Section title={t.settings.discord}>
          <Row label={t.settings.discordActivity} hint={t.settings.discordActivityHint}>
            <Switch label={t.settings.discordActivity} checked={discordPresence} onChange={(v) => set('discordPresence', v)} />
          </Row>
          <Row label={t.settings.discordBook} hint={t.settings.discordBookHint}>
            <Switch
              label={t.settings.discordBook}
              checked={discordShowBook}
              disabled={!discordPresence}
              onChange={(v) => set('discordShowBook', v)}
            />
          </Row>
        </Section>

        <Section title={t.settings.updates}>
          <UpdateRow />
        </Section>
      </div>
    </div>
  )
}

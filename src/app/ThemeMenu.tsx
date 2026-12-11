import { Check, Monitor, Moon, Settings, Sun } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useNavigate } from 'react-router'
import { useT } from '../i18n'
import { APP_THEMES, type AppTheme } from '../lib/appTheme'
import { useSettings } from '../stores/settings'

export const APP_THEME_ICONS: Record<AppTheme, typeof Sun> = { system: Monitor, light: Sun, dark: Moon }

/** Selector rápido del tema de la interfaz (Sistema / Claro / Oscuro) en la barra de título. */
export function ThemeMenu() {
  const navigate = useNavigate()
  const t = useT()
  const theme = useSettings((s) => s.appTheme)
  const Icon = APP_THEME_ICONS[theme]
  const label = t.themeMenu.aria(t.appThemes[theme])

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button className="icon-btn mr-1 size-8 self-center" aria-label={label} title={label}>
          <Icon size={16} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu w-[232px]" align="end" sideOffset={6} collisionPadding={8}>
          <DropdownMenu.Label className="menu-label">{t.themeMenu.title}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            value={theme}
            onValueChange={(value) => useSettings.getState().set('appTheme', value as AppTheme)}
          >
            {APP_THEMES.map((id) => {
              const ItemIcon = APP_THEME_ICONS[id]
              return (
                <DropdownMenu.RadioItem key={id} value={id} className="menu-item">
                  <ItemIcon size={15} className="text-muted" />
                  <span className="flex-1">{t.appThemes[id]}</span>
                  <DropdownMenu.ItemIndicator>
                    <Check size={15} className="text-accent-text" />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              )
            })}
          </DropdownMenu.RadioGroup>
          <p className="px-2.5 py-1.5 text-[11px] leading-snug text-subtle">{t.themeMenu.hint}</p>
          <DropdownMenu.Separator className="menu-sep" />
          <DropdownMenu.Item className="menu-item" onSelect={() => navigate('/settings')}>
            <Settings size={15} className="text-muted" />
            {t.themeMenu.allSettings}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

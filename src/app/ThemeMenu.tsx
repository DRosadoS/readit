import { getVersion } from '@tauri-apps/api/app'
import { Check, Monitor, Moon, RefreshCw, Sun } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { APP_THEMES, type AppTheme } from '../lib/appTheme'
import { useEffect, useState } from 'react'
import { useSettings } from '../stores/settings'
import { useUpdate } from '../stores/update'

const ICONS: Record<AppTheme, typeof Sun> = { system: Monitor, light: Sun, dark: Moon }

function UpdateStatusText() {
  const status = useUpdate((s) => s.status)
  const [version, setVersion] = useState('')
  useEffect(() => {
    void getVersion().then(setVersion)
  }, [])
  const text =
    status.kind === 'checking'
      ? 'Buscando…'
      : status.kind === 'uptodate'
        ? 'Tienes la última versión'
        : status.kind === 'error' && !status.update
          ? 'Sin conexión con el servidor'
          : null
  return (
    <p className="px-2.5 pb-1.5 text-[11px] text-subtle">
      ReadIt {version}
      {text && ` · ${text}`}
    </p>
  )
}

function DiscordItems() {
  const enabled = useSettings((s) => s.discordPresence)
  const showBook = useSettings((s) => s.discordShowBook)
  const { set } = useSettings.getState()
  return (
    <>
      <DropdownMenu.Label className="menu-label">Discord</DropdownMenu.Label>
      <DropdownMenu.CheckboxItem
        className="menu-item"
        checked={enabled}
        onCheckedChange={(v) => set('discordPresence', v)}
        onSelect={(e) => e.preventDefault()}
      >
        <span className="flex-1">Mostrar actividad</span>
        <DropdownMenu.ItemIndicator>
          <Check size={15} className="text-accent-text" />
        </DropdownMenu.ItemIndicator>
      </DropdownMenu.CheckboxItem>
      <DropdownMenu.CheckboxItem
        className="menu-item"
        checked={showBook}
        disabled={!enabled}
        onCheckedChange={(v) => set('discordShowBook', v)}
        onSelect={(e) => e.preventDefault()}
      >
        <span className="flex-1">Mostrar el libro que leo</span>
        <DropdownMenu.ItemIndicator>
          <Check size={15} className="text-accent-text" />
        </DropdownMenu.ItemIndicator>
      </DropdownMenu.CheckboxItem>
    </>
  )
}

/** Selector del tema de la interfaz (Sistema / Claro / Oscuro) en la barra de título. */
export function ThemeMenu() {
  const theme = useSettings((s) => s.appTheme)
  const Icon = ICONS[theme]
  const label = APP_THEMES.find((t) => t.id === theme)?.label

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button className="icon-btn mr-1 size-8 self-center" aria-label={`Tema: ${label}`} title={`Tema: ${label}`}>
          <Icon size={16} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu w-[232px]" align="end" sideOffset={6} collisionPadding={8}>
          <DropdownMenu.Label className="menu-label">Tema de la app</DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            value={theme}
            onValueChange={(value) => useSettings.getState().set('appTheme', value as AppTheme)}
          >
            {APP_THEMES.map(({ id, label }) => {
              const ItemIcon = ICONS[id]
              return (
                <DropdownMenu.RadioItem key={id} value={id} className="menu-item">
                  <ItemIcon size={15} className="text-muted" />
                  <span className="flex-1">{label}</span>
                  <DropdownMenu.ItemIndicator>
                    <Check size={15} className="text-accent-text" />
                  </DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              )
            })}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="menu-sep" />
          <DiscordItems />
          <DropdownMenu.Separator className="menu-sep" />
          <DropdownMenu.Item
            className="menu-item"
            onSelect={(e) => {
              e.preventDefault()
              void useUpdate.getState().check(true)
            }}
          >
            <RefreshCw size={15} className="text-muted" />
            Buscar actualizaciones
          </DropdownMenu.Item>
          <UpdateStatusText />
          <DropdownMenu.Separator className="menu-sep" />
          <p className="px-2.5 py-1.5 text-[11px] leading-snug text-subtle">
            «Sistema» sigue el modo de Windows. Los libros tienen su propio tema en el botón Aa.
          </p>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

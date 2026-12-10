import type { LucideIcon } from 'lucide-react'
import { ChevronRight } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'

/** Modelo de menú compartido entre menús contextuales (clic derecho) y desplegables (botón "…"). */
export type MenuEntry =
  | { type: 'item'; label: string; icon?: LucideIcon; onSelect(): void; danger?: boolean; disabled?: boolean }
  | { type: 'separator' }
  | { type: 'label'; label: string }
  | { type: 'sub'; label: string; icon?: LucideIcon; entries: MenuEntry[] }

// ContextMenu y DropdownMenu de Radix exponen las mismas piezas con las mismas props.
type MenuParts = Pick<typeof DropdownMenu, 'Item' | 'Separator' | 'Label' | 'Sub' | 'SubTrigger' | 'SubContent' | 'Portal'>

export function MenuEntries({ entries, parts }: { entries: MenuEntry[]; parts: MenuParts }) {
  const M = parts
  return (
    <>
      {entries.map((entry, i) => {
        switch (entry.type) {
          case 'separator':
            return <M.Separator key={i} className="menu-sep" />
          case 'label':
            return (
              <M.Label key={i} className="menu-label">
                {entry.label}
              </M.Label>
            )
          case 'sub':
            return (
              <M.Sub key={i}>
                <M.SubTrigger className="menu-item">
                  {entry.icon && <entry.icon size={15} className="text-muted" />}
                  <span className="flex-1">{entry.label}</span>
                  <ChevronRight size={14} className="text-muted" />
                </M.SubTrigger>
                <M.Portal>
                  <M.SubContent className="menu" sideOffset={4} collisionPadding={8}>
                    <MenuEntries entries={entry.entries} parts={parts} />
                  </M.SubContent>
                </M.Portal>
              </M.Sub>
            )
          case 'item': {
            const Icon = entry.icon
            return (
              <M.Item
                key={i}
                className={`menu-item ${entry.danger ? 'danger' : ''}`}
                disabled={entry.disabled}
                onSelect={entry.onSelect}
              >
                {Icon ? <Icon size={15} className={entry.danger ? '' : 'text-muted'} /> : <span className="w-[15px]" />}
                {entry.label}
              </M.Item>
            )
          }
        }
      })}
    </>
  )
}

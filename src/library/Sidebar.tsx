import { BarChart3, BookMarked, BookOpen, CircleCheck, Compass, Folder, Library, Pencil, Plus, Search, Settings, StickyNote, Trash2, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ContextMenu } from 'radix-ui'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { confirmDialog, promptDialog } from '../app/dialogs'
import { dailySeconds } from '../db/sessions'
import type { Collection } from '../db/types'
import { getT, useT } from '../i18n'
import { useCatalog } from '../catalog/store'
import { useLibrary } from '../stores/library'
import { useSettings } from '../stores/settings'
import { toast } from '../stores/toasts'
import { useUi } from '../stores/ui'
import { dayKey, secondsOn } from '../stats/streaks'
import { BOOK_DRAG_TYPE } from './BookCard'
import { parseShelf, type Shelf } from './shelves'
import { createCollectionInteractive } from './useBookMenu'

const COLLECTION_DRAG_TYPE = 'application/x-readit-collection'

function NavItem({
  to,
  icon: Icon,
  label,
  count,
  active,
  children,
  ...rest
}: {
  to: string
  icon: LucideIcon
  label: string
  count?: number
  active: boolean
  children?: ReactNode
} & React.HTMLAttributes<HTMLAnchorElement>) {
  return (
    <Link
      to={to}
      draggable={false}
      className={`relative flex h-9 items-center gap-3 rounded-md px-3 text-[13px] transition-colors ${
        active ? 'bg-selected font-medium text-fg' : 'text-fg hover:bg-hover'
      }`}
      {...rest}
    >
      {active && <span className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent" />}
      <Icon size={17} className={active ? 'text-accent-text' : 'text-muted'} strokeWidth={1.8} />
      <span className="flex-1 truncate">{label}</span>
      {children}
      {count !== undefined && count > 0 && <span className="text-[12px] text-subtle tabular-nums">{count}</span>}
    </Link>
  )
}

function CollectionItem({ collection, active, count }: { collection: Collection; active: boolean; count: number }) {
  const { addToCollection, renameCollection, deleteCollection, reorderCollections } = useLibrary()
  const [dropping, setDropping] = useState(false)
  const t = useT()

  const rename = async () => {
    const name = await promptDialog({ title: t.sidebar.renameCollection, initial: collection.name, confirmLabel: t.common.save })
    if (name?.trim()) await renameCollection(collection.id, name.trim())
  }
  const remove = async () => {
    const ok = await confirmDialog({
      title: t.sidebar.deleteCollectionTitle(collection.name),
      message: t.sidebar.deleteCollectionMessage,
      confirmLabel: t.common.delete,
      danger: true,
    })
    if (ok) await deleteCollection(collection.id)
  }

  const accepts = (e: React.DragEvent) =>
    e.dataTransfer.types.includes(BOOK_DRAG_TYPE) || e.dataTransfer.types.includes(COLLECTION_DRAG_TYPE)

  return (
    <ContextMenu.Root modal={false}>
      <ContextMenu.Trigger asChild>
        <div
          draggable
          onDragStart={(e) => {
            e.dataTransfer.setData(COLLECTION_DRAG_TYPE, collection.id)
            e.dataTransfer.effectAllowed = 'move'
          }}
          onDragOver={(e) => {
            if (!accepts(e)) return
            e.preventDefault()
            setDropping(true)
          }}
          onDragLeave={() => setDropping(false)}
          onDrop={async (e) => {
            setDropping(false)
            const bookId = e.dataTransfer.getData(BOOK_DRAG_TYPE)
            const movedId = e.dataTransfer.getData(COLLECTION_DRAG_TYPE)
            if (bookId) {
              e.preventDefault()
              await addToCollection(collection.id, bookId)
              const title = useLibrary.getState().books.find((b) => b.id === bookId)?.title
              toast(getT().sidebar.addedToCollection(title ?? '', collection.name), 'success')
            } else if (movedId && movedId !== collection.id) {
              e.preventDefault()
              const ids = useLibrary.getState().collections.map((c) => c.id).filter((id) => id !== movedId)
              ids.splice(ids.indexOf(collection.id), 0, movedId)
              await reorderCollections(ids)
            }
          }}
          className={`rounded-md ${dropping ? 'ring-2 ring-accent ring-inset' : ''}`}
        >
          <NavItem to={`/?shelf=c:${collection.id}`} icon={Folder} label={collection.name} count={count} active={active} />
        </div>
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className="menu">
          <ContextMenu.Item className="menu-item" onSelect={rename}>
            <Pencil size={15} className="text-muted" /> {t.sidebar.rename}
          </ContextMenu.Item>
          <ContextMenu.Item className="menu-item danger" onSelect={remove}>
            <Trash2 size={15} /> {t.sidebar.deleteCollection}
          </ContextMenu.Item>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}

function useTodayMinutes() {
  const location = useLocation()
  const [minutes, setMinutes] = useState(0)
  useEffect(() => {
    void dailySeconds().then((values) => setMinutes(Math.floor(secondsOn(values, dayKey(new Date())) / 60)))
  }, [location.key])
  return minutes
}

function GoalPill() {
  const goal = useSettings((s) => s.dailyGoalMinutes)
  const minutes = useTodayMinutes()
  const t = useT()
  const pct = Math.min(1, minutes / Math.max(1, goal))
  const r = 7
  const c = 2 * Math.PI * r
  return (
    <span className="flex items-center gap-1.5 text-[12px] text-subtle tabular-nums" title={t.sidebar.goalTitle(minutes, goal)}>
      {minutes}/{goal} min
      <svg width="18" height="18" viewBox="0 0 18 18" className="-rotate-90">
        <circle cx="9" cy="9" r={r} fill="none" stroke="var(--line-strong)" strokeWidth="2.5" />
        {pct > 0 && (
          <circle
            cx="9"
            cy="9"
            r={r}
            fill="none"
            stroke="var(--chart-mark)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={`${pct * c} ${c}`}
          />
        )}
      </svg>
    </span>
  )
}

export function Sidebar() {
  const location = useLocation()
  const [params] = useSearchParams()
  const { books, collections, membership } = useLibrary()
  const search = useUi((s) => s.librarySearch)
  const onLibrary = location.pathname === '/'
  const shelf: Shelf = parseShelf(params.get('shelf'))
  const isActive = (s: Shelf) => onLibrary && shelf === s
  const countStatus = (status: string) => books.filter((b) => b.status === status).length
  const downloading = useCatalog((s) => Object.values(s.downloads).filter((d) => d.status !== 'error').length)
  const t = useT()

  return (
    <aside className="flex w-[260px] shrink-0 flex-col pb-3">
      <div className="px-3 pb-3">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-subtle" />
          <input
            className="input bg-elevated/70 pr-8 pl-8"
            placeholder={t.sidebar.searchPlaceholder}
            value={search}
            onChange={(e) => useUi.setState({ librarySearch: e.target.value })}
            onKeyDown={(e) => e.key === 'Escape' && useUi.setState({ librarySearch: '' })}
          />
          {search && (
            <button
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-1 text-muted hover:bg-hover"
              aria-label={t.common.clearSearch}
              onClick={() => useUi.setState({ librarySearch: '' })}
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3">
        <div className="menu-label px-3 pt-1">{t.common.library}</div>
        <NavItem to="/" icon={Library} label={t.shelves.all} count={books.length} active={isActive('all')} />
        <NavItem to="/?shelf=reading" icon={BookOpen} label={t.shelves.reading} count={countStatus('reading')} active={isActive('reading')} />
        <NavItem to="/?shelf=want" icon={BookMarked} label={t.shelves.want} count={countStatus('want')} active={isActive('want')} />
        <NavItem to="/?shelf=finished" icon={CircleCheck} label={t.shelves.finished} count={countStatus('finished')} active={isActive('finished')} />

        <div className="menu-label mt-4 px-3">{t.sidebar.discover}</div>
        <NavItem to="/catalog" icon={Compass} label={t.sidebar.catalog} active={location.pathname === '/catalog'}>
          {downloading > 0 && <span className="size-1.5 animate-pulse rounded-full bg-accent" title={t.sidebar.downloading} />}
        </NavItem>

        <div className="mt-4 flex items-center justify-between pr-1">
          <span className="menu-label px-3">{t.sidebar.collections}</span>
          <button className="icon-btn size-6" aria-label={t.sidebar.newCollection} title={t.sidebar.newCollection} onClick={() => void createCollectionInteractive()}>
            <Plus size={14} />
          </button>
        </div>
        {collections.length === 0 && (
          <p className="px-3 py-1 text-[12px] leading-relaxed text-subtle">
            {t.sidebar.collectionsEmpty}
          </p>
        )}
        {collections.map((c) => (
          <CollectionItem
            key={c.id}
            collection={c}
            active={isActive(`c:${c.id}`)}
            count={membership.filter((m) => m.collection_id === c.id).length}
          />
        ))}
      </nav>

      <div className="mt-2 border-t border-line px-3 pt-2">
        <NavItem to="/notes" icon={StickyNote} label={t.sidebar.notes} active={location.pathname === '/notes'} />
        <NavItem to="/stats" icon={BarChart3} label={t.sidebar.stats} active={location.pathname === '/stats'}>
          <GoalPill />
        </NavItem>
        <NavItem to="/settings" icon={Settings} label={t.sidebar.settings} active={location.pathname === '/settings'} />
      </div>
    </aside>
  )
}

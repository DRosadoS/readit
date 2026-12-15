import { FilePlus2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { ThemeMenu } from '../app/ThemeMenu'
import { UpdateBanner } from '../app/UpdateBanner'
import { WindowControls } from '../app/WindowControls'
import { useT } from '../i18n'
import { useDiscordActivity } from '../lib/discord'
import { useLibrary } from '../stores/library'
import { BookInfoDialog } from './BookInfoDialog'
import { importFiles } from './importBooks'
import { Sidebar } from './Sidebar'

/** Ventana de biblioteca: barra de título propia + barra lateral sobre Mica + contenido. */
export function LibraryLayout() {
  const [fileDrag, setFileDrag] = useState(false)
  const depth = useRef(0)
  const { pathname } = useLocation()
  const bookCount = useLibrary((s) => s.books.length)
  const t = useT()
  useDiscordActivity({
    kind: 'library',
    section: pathname === '/catalog' ? 'catalog' : pathname === '/stats' ? 'stats' : pathname === '/notes' ? 'notes' : 'library',
    books: bookCount,
  })

  const isFileDrag = (e: React.DragEvent) => e.dataTransfer.types.includes('Files')

  return (
    <div className="flex h-full flex-col">
      <header data-tauri-drag-region className="flex h-12 shrink-0 items-center">
        <div data-tauri-drag-region className="flex w-[260px] items-center gap-2.5 pl-4">
          <img src="/logo.png" alt="" className="pointer-events-none size-5" />
          <span data-tauri-drag-region className="text-[14px] font-semibold tracking-tight text-fg">
            Read<span className="text-accent-text">It</span>
          </span>
        </div>
        <div data-tauri-drag-region className="flex-1 self-stretch" />
        <ThemeMenu />
        <WindowControls className="self-start" />
      </header>

      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main
          className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-tl-lg border-t border-l border-line bg-surface"
          onDragEnter={(e) => {
            if (!isFileDrag(e)) return
            depth.current++
            setFileDrag(true)
          }}
          onDragLeave={(e) => {
            if (!isFileDrag(e)) return
            depth.current = Math.max(0, depth.current - 1)
            if (!depth.current) setFileDrag(false)
          }}
          onDragOver={(e) => {
            if (!isFileDrag(e)) return
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={(e) => {
            if (!isFileDrag(e)) return
            e.preventDefault()
            depth.current = 0
            setFileDrag(false)
            void importFiles(Array.from(e.dataTransfer.files))
          }}
        >
          <Outlet />
          {fileDrag && (
            <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-accent bg-accent-soft backdrop-blur-[2px]">
              <FilePlus2 size={40} className="text-accent-text" strokeWidth={1.5} />
              <p className="text-[15px] font-semibold">{t.app.dropTitle}</p>
              <p className="text-[12px] text-muted">{t.app.dropFormats}</p>
            </div>
          )}
        </main>
      </div>
      <BookInfoDialog />
      <UpdateBanner />
    </div>
  )
}

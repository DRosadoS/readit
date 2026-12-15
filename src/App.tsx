import { useEffect, useState } from 'react'
import { createHashRouter, RouterProvider } from 'react-router'
import { DialogHost } from './app/dialogs'
import { Root } from './app/Root'
import { Toaster } from './app/Toaster'
import { UpdateBanner } from './app/UpdateBanner'
import { WindowControls } from './app/WindowControls'
import { LibraryLayout } from './library/LibraryLayout'
import { LibraryView } from './library/LibraryView'
import { errorMessage } from './lib/format'
import { ReaderView } from './reader/ReaderView'
import { StatsView } from './stats/StatsView'
import { NotesView } from './notes/NotesView'
import { CatalogView } from './catalog/CatalogView'
import { SettingsView } from './settings/SettingsView'
import { useT } from './i18n'
import { useLibrary } from './stores/library'
import { useSettings } from './stores/settings'
import { applyAppTheme } from './lib/appTheme'
import { initPaths } from './lib/paths'
import { startUpdateChecks } from './stores/update'

const router = createHashRouter([
  {
    element: <Root />,
    children: [
      {
        path: '/',
        element: <LibraryLayout />,
        children: [
          { index: true, element: <LibraryView /> },
          { path: 'stats', element: <StatsView /> },
          { path: 'notes', element: <NotesView /> },
          { path: 'catalog', element: <CatalogView /> },
          { path: 'settings', element: <SettingsView /> },
        ],
      },
      { path: '/read/:bookId', element: <ReaderView /> },
    ],
  },
])

export function App() {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const appTheme = useSettings((s) => s.appTheme)
  const t = useT()

  // Tema de la interfaz (Sistema / Claro / Oscuro), en cuanto se conocen los ajustes y al cambiarlo
  useEffect(() => {
    if (ready) applyAppTheme(appTheme)
  }, [ready, appTheme])

  // Busca versiones nuevas al arrancar y cada pocas horas (solo en la app instalada).
  // También si la biblioteca no abre: una versión nueva puede ser justo lo que lo arregla.
  useEffect(() => {
    if (ready || error) startUpdateChecks()
  }, [ready, error])

  useEffect(() => {
    Promise.all([initPaths(), useSettings.getState().load(), useLibrary.getState().load()])
      .then(() => setReady(true))
      .catch((e) => setError(errorMessage(e)))
  }, [])

  if (error) {
    return (
      <div className="flex h-full flex-col bg-surface">
        <div data-tauri-drag-region className="flex h-9 justify-end">
          <WindowControls />
        </div>
        <div className="m-auto max-w-md p-8 text-center">
          <h1 className="mb-2 text-lg font-semibold">{t.app.libraryOpenError}</h1>
          <p className="text-muted">{error}</p>
        </div>
        <UpdateBanner />
      </div>
    )
  }
  if (!ready) return <div data-tauri-drag-region className="h-full bg-surface" />

  return (
    <>
      <RouterProvider router={router} />
      <DialogHost />
      <Toaster />
    </>
  )
}

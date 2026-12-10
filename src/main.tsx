import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/literata'
import '@fontsource/atkinson-hyperlegible'
import './styles/app.css'
import { App } from './App'
import { applyCachedAppTheme } from './lib/appTheme'

// Tema de la interfaz antes del primer pintado (el definitivo llega con los ajustes)
applyCachedAppTheme()

// Solo en desarrollo: utilidades para probar la app desde DevTools (se eliminan en la build)
if (import.meta.env.DEV) {
  void Promise.all([import('./library/importBooks'), import('./stores/library'), import('./stores/settings'), import('./stores/update')]).then(
    ([importer, library, settings, update]) => {
      Object.assign(window, {
        __readit: { importPaths: importer.importPaths, library: library.useLibrary, settings: settings.useSettings, update: update.useUpdate },
      })
    },
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

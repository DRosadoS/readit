import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { useEffect } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { importPaths } from '../library/importBooks'

/**
 * Raíz de la app: gestiona "Abrir con ReadIt" (argumentos al arrancar y desde
 * una segunda instancia) y evita que WebView2 navegue al soltar un archivo fuera
 * de una zona de destino.
 */
export function Root() {
  const navigate = useNavigate()

  useEffect(() => {
    const openPaths = async (paths: string[]) => {
      if (!paths.length) return
      const { added, duplicates } = await importPaths(paths)
      const target = [...added, ...duplicates]
      if (target.length === 1) navigate(`/read/${target[0].id}`)
      else if (target.length > 1) navigate('/')
    }

    void invoke<string[]>('take_pending_open').then(openPaths)
    const unlisten = listen<string[]>('open-files', (e) => void openPaths(e.payload))

    const prevent = (e: DragEvent) => e.preventDefault()
    window.addEventListener('dragover', prevent)
    window.addEventListener('drop', prevent)
    return () => {
      void unlisten.then((fn) => fn())
      window.removeEventListener('dragover', prevent)
      window.removeEventListener('drop', prevent)
    }
  }, [navigate])

  return <Outlet />
}

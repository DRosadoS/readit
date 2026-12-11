import { invoke } from '@tauri-apps/api/core'
import { getT } from '../i18n'

/** Descarga una página de catálogo (la petición la hace Rust: sin CORS y sin abrir la CSP). */
export const catalogFetch = (url: string) => invoke<string>('catalog_fetch', { url })

export async function catalogJson<T>(url: string): Promise<T> {
  const text = await catalogFetch(url)
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error(getT().catalog.invalidResponse)
  }
}

// Portadas: se descargan por Rust y se muestran como blob:. Caché por URL durante la sesión.
const images = new Map<string, Promise<string | null>>()
let active = 0
const queue: (() => void)[] = []
const MAX_PARALLEL = 6

async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (active >= MAX_PARALLEL) await new Promise<void>((r) => queue.push(r))
  active++
  try {
    return await task()
  } finally {
    active--
    queue.shift()?.()
  }
}

export function catalogImage(url: string): Promise<string | null> {
  if (url.startsWith('data:')) return Promise.resolve(url)
  let pending = images.get(url)
  if (!pending) {
    pending = limited(() => invoke<ArrayBuffer>('catalog_image', { url }))
      .then((bytes) => URL.createObjectURL(new Blob([bytes])))
      .catch(() => null)
    images.set(url, pending)
  }
  return pending
}

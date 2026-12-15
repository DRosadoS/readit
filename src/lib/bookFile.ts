import { convertFileSrc } from '@tauri-apps/api/core'
import type { Book } from '../db/types'
import { libraryPath } from './paths'

// foliate-js decide el formato por el nombre/tipo (CBZ, FB2, FBZ) o por el contenido (EPUB, MOBI).
const MIME: Record<string, string> = {
  epub: 'application/epub+zip',
  mobi: 'application/x-mobipocket-ebook',
  azw3: 'application/vnd.amazon.ebook',
  azw: 'application/vnd.amazon.ebook',
  fb2: 'application/x-fictionbook+xml',
  fbz: 'application/x-zip-compressed-fb2',
  cbz: 'application/vnd.comicbook+zip',
}

/** Lee el libro de la biblioteca (asset protocol) y lo devuelve como File para foliate-js. `path` es relativa (`library/…`). */
export async function loadBookFile(path: string, format: string): Promise<File> {
  const res = await fetch(convertFileSrc(libraryPath(path)))
  if (!res.ok) throw new Error(`ERR:file_read:${res.status}`)
  const blob = await res.blob()
  return new File([blob], `book.${format}`, { type: MIME[format] ?? '' })
}

export const coverUrl = (book: Pick<Book, 'cover_path'>) => (book.cover_path ? convertFileSrc(libraryPath(book.cover_path)) : null)

/** Reduce la portada a un JPEG de como mucho 600 px de alto (sirve también para SVG). */
export async function resizeCover(blob: Blob, maxHeight = 600): Promise<Uint8Array | null> {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const w0 = img.naturalWidth || 400
    const h0 = img.naturalHeight || 600
    const scale = Math.min(1, maxHeight / h0)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w0 * scale)
    canvas.height = Math.round(h0 * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86))
    return out ? new Uint8Array(await out.arrayBuffer()) : null
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}

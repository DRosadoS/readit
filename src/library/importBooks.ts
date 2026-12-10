import { Channel, invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'
import { uid } from '../db/client'
import { findBookByHash, insertBook } from '../db/books'
import type { Book } from '../db/types'
import { loadBookFile, resizeCover } from '../lib/bookFile'
import { errorMessage } from '../lib/format'
import { normalizeMetadata } from '../lib/metadata'
import { useLibrary } from '../stores/library'
import { toast } from '../stores/toasts'

/** Respuesta de los comandos Rust import_book / import_book_bytes. */
interface ImportedFile {
  hash: string
  path: string
  format: string
  fileName: string
}

export interface ImportSummary {
  added: Book[]
  duplicates: Book[]
  failed: { name: string; error: string }[]
}

export const BOOK_EXTENSIONS = ['epub', 'mobi', 'azw3', 'azw', 'fb2', 'fbz', 'cbz']

export const isBookFileName = (name: string) => /\.(epub|mobi|azw3?|fb2|fbz|cbz)$/i.test(name) || /\.fb2\.zip$/i.test(name)

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path

interface Job {
  name: string
  run(): Promise<ImportedFile>
}

/** Abre el diálogo de Windows para elegir libros y los importa. */
export async function pickAndImport(): Promise<ImportSummary | null> {
  const picked = await open({
    title: 'Añadir libros a ReadIt',
    multiple: true,
    directory: false,
    filters: [{ name: 'Libros electrónicos', extensions: BOOK_EXTENSIONS }],
  })
  if (!picked) return null
  return importPaths(Array.isArray(picked) ? picked : [picked])
}

export function importPaths(paths: string[]): Promise<ImportSummary> {
  return runImport(
    paths.map((path) => ({
      name: baseName(path),
      run: () => invoke<ImportedFile>('import_book', { path }),
    })),
  )
}

/**
 * Descarga un libro del catálogo y lo importa. `onProgress` recibe la fracción descargada
 * (o `null` si el servidor no dice el tamaño).
 */
export function importFromUrl(
  url: string,
  fileName: string,
  title: string,
  onProgress: (fraction: number | null) => void,
): Promise<ImportSummary> {
  return runImport([
    {
      name: title,
      run: () => {
        const channel = new Channel<{ received: number; total: number | null }>()
        channel.onmessage = ({ received, total }) => onProgress(total ? Math.min(1, received / total) : null)
        return invoke<ImportedFile>('download_book', { url, fileName, onProgress: channel })
      },
    },
  ])
}

/** Archivos soltados desde el Explorador (drag & drop HTML5). */
export function importFiles(files: File[]): Promise<ImportSummary> {
  return runImport(
    files
      .filter((f) => isBookFileName(f.name))
      .map((f) => ({
        name: f.name,
        run: async () =>
          invoke<ImportedFile>('import_book_bytes', new Uint8Array(await f.arrayBuffer()), {
            headers: { 'x-file-name': encodeURIComponent(f.name) },
          }),
      })),
  )
}

async function runImport(jobs: Job[]): Promise<ImportSummary> {
  const summary: ImportSummary = { added: [], duplicates: [], failed: [] }
  if (!jobs.length) {
    toast('No hay libros compatibles (EPUB, MOBI, AZW3, FB2, CBZ)', 'error')
    return summary
  }
  if (jobs.length > 1) toast(`Importando ${jobs.length} libros…`)
  // De uno en uno para no cargar varios libros grandes en memoria a la vez
  for (const job of jobs) {
    try {
      const imported = await job.run()
      const existing = await findBookByHash(imported.hash)
      if (existing) {
        summary.duplicates.push(existing)
        continue
      }
      const book = await createBook(imported)
      useLibrary.getState().addBook(book)
      summary.added.push(book)
    } catch (e) {
      console.error(e)
      summary.failed.push({ name: job.name, error: errorMessage(e) })
    }
  }
  reportSummary(summary)
  return summary
}

async function createBook(imp: ImportedFile): Promise<Book> {
  const { makeBook } = await import('foliate-js/view.js')
  const file = await loadBookFile(imp.path, imp.format)
  let parsed
  try {
    parsed = await makeBook(file)
  } catch (e) {
    await invoke('delete_book_files', { paths: [imp.path] }).catch(() => {})
    throw new Error(`No se pudo leer el libro: ${errorMessage(e)}`)
  }
  const meta = normalizeMetadata(parsed.metadata, imp.fileName)
  const id = uid()
  let cover_path: string | null = null
  try {
    const blob = await parsed.getCover?.()
    const jpeg = blob ? await resizeCover(blob) : null
    if (jpeg) cover_path = await invoke<string>('save_cover', jpeg, { headers: { 'x-book-id': id } })
  } catch (e) {
    console.warn('No se pudo extraer la portada', e)
  }
  parsed.destroy?.()
  return insertBook({ id, hash: imp.hash, ...meta, format: imp.format, file_path: imp.path, cover_path })
}

function reportSummary({ added, duplicates, failed }: ImportSummary) {
  if (added.length === 1) toast(`Añadido «${added[0].title}»`, 'success')
  else if (added.length > 1) toast(`${added.length} libros añadidos`, 'success')
  if (duplicates.length === 1) toast(`«${duplicates[0].title}» ya estaba en tu biblioteca`)
  else if (duplicates.length > 1) toast(`${duplicates.length} libros ya estaban en tu biblioteca`)
  for (const f of failed) toast(`${f.name}: ${f.error}`, 'error', 8000)
}

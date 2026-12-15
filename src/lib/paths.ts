import { appDataDir } from '@tauri-apps/api/path'

let dataDir = ''

/**
 * Looks up the app data directory. Books and covers are stored in the database as paths relative to it
 * ("library/<hash>.epub", "covers/<id>.jpg"), because the directory differs between computers.
 * Call it once, before anything shows a book.
 */
export async function initPaths() {
  dataDir = await appDataDir()
}

/** Joins a directory and a relative path with the separator the directory already uses. */
export function joinPath(dir: string, rel: string): string {
  const sep = dir.includes('\\') ? '\\' : '/'
  return dir.replace(/[\\/]+$/, '') + sep + rel.split('/').join(sep)
}

/** Absolute location of a library file from the relative path stored in the database. */
export const libraryPath = (rel: string) => joinPath(dataDir, rel)

import Database from '@tauri-apps/plugin-sql'

// Las migraciones se registran en src-tauri/src/lib.rs con esta misma URL.
const DB_URL = 'sqlite:readit.db'

let db: Promise<Database> | undefined

export const getDb = () => (db ??= Database.load(DB_URL))

export async function select<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  return (await getDb()).select<T[]>(sql, params)
}

export async function execute(sql: string, params: unknown[] = []) {
  return (await getDb()).execute(sql, params)
}

export const now = () => Date.now()
export const uid = () => crypto.randomUUID()

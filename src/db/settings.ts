import { execute, select } from './client'

export async function loadSettings(): Promise<Record<string, unknown>> {
  const rows = await select<{ key: string; value: string }>('SELECT key, value FROM settings')
  const out: Record<string, unknown> = {}
  for (const { key, value } of rows) {
    try {
      out[key] = JSON.parse(value)
    } catch {
      // valor corrupto: se ignora y se usa el predeterminado
    }
  }
  return out
}

export const saveSetting = (key: string, value: unknown) =>
  execute('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
    key,
    JSON.stringify(value),
  ])

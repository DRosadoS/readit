// Portada generada para libros sin imagen de portada: degradado estable por libro.

const PALETTES: [string, string][] = [
  ['#3a6073', '#16222a'],
  ['#8e2de2', '#4a00e0'],
  ['#c94b4b', '#4b134f'],
  ['#d9480f', '#7c2d12'],
  ['#2b5876', '#4e4376'],
  ['#0f766e', '#134e4a'],
  ['#b45309', '#78350f'],
  ['#334155', '#0f172a'],
  ['#9d174d', '#500724'],
  ['#3f6212', '#1a2e05'],
]

function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function coverGradient(seed: string): string {
  const [a, b] = PALETTES[hashString(seed) % PALETTES.length]
  return `linear-gradient(160deg, ${a}, ${b})`
}

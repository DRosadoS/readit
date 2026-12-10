export type ThemeId = 'auto' | 'light' | 'sepia' | 'gray' | 'dark' | 'black'
export type FontId = 'original' | 'literata' | 'georgia' | 'palatino' | 'atkinson' | 'segoe'
export type MarginId = 'narrow' | 'normal' | 'wide'

export interface ThemeColors {
  bg: string
  fg: string
  link: string
  /** color de acento de la interfaz del lector sobre este fondo (≥ 4.5:1) */
  accent: string
  dark: boolean
}

export const THEMES: Record<Exclude<ThemeId, 'auto'>, ThemeColors & { label: string }> = {
  // Paleta ReadIt: enlaces en violeta; Gris y Oscuro usan los grises azulados de la marca
  light: { label: 'Claro', bg: '#ffffff', fg: '#111827', link: '#6d28d9', accent: '#7c3aed', dark: false },
  sepia: { label: 'Sepia', bg: '#f6efe1', fg: '#4b3b28', link: '#6d28d9', accent: '#7c3aed', dark: false },
  gray: { label: 'Gris', bg: '#374151', fg: '#e5e7eb', link: '#c4b5fd', accent: '#c4b5fd', dark: true },
  dark: { label: 'Oscuro', bg: '#111827', fg: '#d1d5db', link: '#c4b5fd', accent: '#a78bfa', dark: true },
  black: { label: 'Negro', bg: '#000000', fg: '#cbd5e1', link: '#c4b5fd', accent: '#a78bfa', dark: true },
}

export function resolveTheme(id: ThemeId, systemDark: boolean): ThemeColors {
  if (id === 'auto') return systemDark ? THEMES.dark : THEMES.light
  return THEMES[id]
}

/** `family`: dentro del libro (fuentes propias con @font-face). `preview`: en la interfaz. */
export const FONTS: Record<FontId, { label: string; family: string | null; preview?: string }> = {
  original: { label: 'Original', family: null },
  literata: { label: 'Literata', family: '"Readit Literata", Georgia, serif', preview: '"Literata Variable", Georgia, serif' },
  georgia: { label: 'Georgia', family: 'Georgia, "Times New Roman", serif' },
  palatino: { label: 'Palatino', family: '"Palatino Linotype", Palatino, "Book Antiqua", serif' },
  atkinson: { label: 'Atkinson', family: '"Readit Atkinson", "Segoe UI", sans-serif', preview: '"Atkinson Hyperlegible", sans-serif' },
  segoe: { label: 'Segoe UI', family: '"Segoe UI Variable Text", "Segoe UI", sans-serif' },
}

/** Márgenes → atributos del paginador de foliate-js (gap en %, ancho máximo de columna en px). */
export const MARGINS: Record<MarginId, { label: string; gap: number; maxInline: number }> = {
  narrow: { label: 'Estrechos', gap: 4, maxInline: 860 },
  normal: { label: 'Normales', gap: 7, maxInline: 720 },
  wide: { label: 'Amplios', gap: 11, maxInline: 600 },
}

export const LINE_HEIGHTS = [
  { label: 'Compacto', value: 1.3 },
  { label: 'Normal', value: 1.5 },
  { label: 'Amplio', value: 1.75 },
] as const

export const HIGHLIGHT_COLORS = {
  yellow: { label: 'Amarillo', hex: '#f5c518' },
  green: { label: 'Verde', hex: '#4cc36b' },
  blue: { label: 'Azul', hex: '#4a9df8' },
  pink: { label: 'Rosa', hex: '#f0609e' },
  purple: { label: 'Morado', hex: '#a46cf2' },
} as const

/** Mezcla dos colores #rrggbb; `t` es el peso del segundo (0–1). */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  return (
    '#' +
    [16, 8, 0]
      .map((s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t))
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  )
}

/** Tema para ventanas sobre la página (notas al pie): en temas oscuros, un fondo algo más claro. */
export const elevatedTheme = (theme: ThemeColors): ThemeColors => (theme.dark ? { ...theme, bg: mixHex(theme.bg, theme.fg, 0.08) } : theme)

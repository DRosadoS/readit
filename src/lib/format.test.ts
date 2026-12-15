import { describe, expect, it } from 'vitest'
import { formatSize } from './format'

describe('formatSize', () => {
  it('uses binary units with one decimal at most', () => {
    expect(formatSize(0)).toBe('0 B')
    expect(formatSize(900)).toBe('900 B')
    expect(formatSize(1536)).toBe('1.5 KB')
    expect(formatSize(250_000_000)).toBe('238.4 MB')
    expect(formatSize(3 * 1024 ** 3)).toBe('3 GB')
  })
})

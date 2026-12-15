import { describe, expect, it } from 'vitest'
import { joinPath } from './paths'

describe('joinPath', () => {
  it('uses the separator of the directory', () => {
    expect(joinPath('C:\\Users\\me\\AppData\\Roaming\\com.readit.desktop', 'library/ab12.epub')).toBe(
      'C:\\Users\\me\\AppData\\Roaming\\com.readit.desktop\\library\\ab12.epub',
    )
    expect(joinPath('/home/me/.local/share/com.readit.desktop', 'covers/x.jpg')).toBe(
      '/home/me/.local/share/com.readit.desktop/covers/x.jpg',
    )
  })

  it('does not double the separator at the end of the directory', () => {
    expect(joinPath('C:\\data\\', 'library/a.epub')).toBe('C:\\data\\library\\a.epub')
    expect(joinPath('/data//', 'library/a.epub')).toBe('/data/library/a.epub')
  })
})

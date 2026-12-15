import { compare } from 'foliate-js/epubcfi.js'
import type { Annotation } from '../db/types'

/** Orders annotations by their position in the book (falls back to creation time if a position can't be compared). */
export const byPosition = (a: Annotation, b: Annotation) => {
  try {
    return compare(a.cfi, b.cfi)
  } catch {
    return a.created_at - b.created_at
  }
}

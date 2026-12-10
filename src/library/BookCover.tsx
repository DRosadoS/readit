import { useState } from 'react'
import type { Book } from '../db/types'
import { coverUrl } from '../lib/bookFile'
import { coverGradient } from './coverGen'

type CoverBook = Pick<Book, 'hash' | 'title' | 'author' | 'cover_path'>

/**
 * Portada del libro. Si no tiene imagen, genera una con degradado, título y autor.
 * `fill`: la portada generada ocupa todo el contenedor (que debe tener proporción 2:3).
 */
export function BookCover({ book, className = '' }: { book: CoverBook; className?: string }) {
  const url = coverUrl(book)
  const [failed, setFailed] = useState(false)

  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        draggable={false}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`block max-h-full max-w-full rounded-[3px] object-contain shadow-cover ${className}`}
      />
    )
  }

  return (
    <div
      className={`@container flex aspect-[2/3] h-full max-w-full flex-col justify-between overflow-hidden rounded-[3px] p-[9%] text-white shadow-cover ${className}`}
      style={{ background: coverGradient(book.hash) }}
    >
      <div className="line-clamp-5 font-serif text-[11cqw] leading-[1.15] font-semibold [text-wrap:balance]">
        {book.title}
      </div>
      <div className="line-clamp-2 text-[7.5cqw] leading-snug opacity-80">{book.author}</div>
    </div>
  )
}

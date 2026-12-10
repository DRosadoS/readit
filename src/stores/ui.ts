import { create } from 'zustand'

interface UiState {
  /** Libro cuyo diálogo de información está abierto */
  infoBookId: string | null
  /** Texto del buscador de la biblioteca */
  librarySearch: string
}

export const useUi = create<UiState>(() => ({
  infoBookId: null,
  librarySearch: '',
}))

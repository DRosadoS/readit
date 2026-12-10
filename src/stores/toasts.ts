import { create } from 'zustand'

export interface Toast {
  id: number
  message: string
  kind: 'info' | 'success' | 'error'
}

interface ToastState {
  toasts: Toast[]
  dismiss(id: number): void
}

let nextId = 1

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))

export function toast(message: string, kind: Toast['kind'] = 'info', ms = 4500) {
  const id = nextId++
  useToasts.setState((s) => ({ toasts: [...s.toasts, { id, message, kind }] }))
  setTimeout(() => useToasts.getState().dismiss(id), ms)
}

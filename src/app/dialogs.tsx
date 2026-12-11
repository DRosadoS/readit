import { Dialog } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { useT } from '../i18n'

/* Diálogos imperativos: `await confirmDialog({...})` / `await promptDialog({...})`. */

interface ConfirmRequest {
  kind: 'confirm'
  title: string
  message?: string
  confirmLabel?: string
  danger?: boolean
  resolve(ok: boolean): void
}

interface PromptRequest {
  kind: 'prompt'
  title: string
  label?: string
  initial?: string
  confirmLabel?: string
  multiline?: boolean
  placeholder?: string
  resolve(value: string | null): void
}

type Request = ConfirmRequest | PromptRequest

const useDialogs = create<{ current: Request | null }>(() => ({ current: null }))

export function confirmDialog(opts: Omit<ConfirmRequest, 'kind' | 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => useDialogs.setState({ current: { kind: 'confirm', ...opts, resolve } }))
}

export function promptDialog(opts: Omit<PromptRequest, 'kind' | 'resolve'>): Promise<string | null> {
  return new Promise((resolve) => useDialogs.setState({ current: { kind: 'prompt', ...opts, resolve } }))
}

export function DialogHost() {
  const current = useDialogs((s) => s.current)
  const t = useT()
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)

  useEffect(() => {
    if (current?.kind === 'prompt') setValue(current.initial ?? '')
  }, [current])

  const close = (result: boolean) => {
    if (!current) return
    useDialogs.setState({ current: null })
    if (current.kind === 'confirm') current.resolve(result)
    else current.resolve(result ? value : null)
  }

  const canSubmit = current?.kind !== 'prompt' || current.multiline || value.trim().length > 0

  return (
    <Dialog.Root open={!!current} onOpenChange={(open) => !open && close(false)}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className="dialog"
          onOpenAutoFocus={(e) => {
            if (current?.kind === 'prompt') {
              e.preventDefault()
              requestAnimationFrame(() => inputRef.current?.select())
            }
          }}
        >
          {current && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (canSubmit) close(true)
              }}
            >
              <Dialog.Title className="mb-2 font-display text-[17px] font-semibold">{current.title}</Dialog.Title>
              {current.kind === 'confirm' ? (
                <Dialog.Description className="text-[13px] leading-relaxed text-muted">
                  {current.message}
                </Dialog.Description>
              ) : (
                <>
                  <Dialog.Description className={current.label ? 'mb-2 text-[13px] text-muted' : 'sr-only'}>
                    {current.label ?? current.title}
                  </Dialog.Description>
                  {current.multiline ? (
                    <textarea
                      ref={inputRef}
                      className="input h-32 resize-none py-2 leading-relaxed"
                      value={value}
                      placeholder={current.placeholder}
                      onChange={(e) => setValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault()
                          close(true)
                        }
                      }}
                    />
                  ) : (
                    <input
                      ref={inputRef}
                      className="input"
                      value={value}
                      placeholder={current.placeholder}
                      onChange={(e) => setValue(e.target.value)}
                    />
                  )}
                </>
              )}
              <div className="mt-6 flex justify-end gap-2">
                <button type="button" className="btn" onClick={() => close(false)}>
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={current.kind === 'confirm' && current.danger ? 'btn-danger' : 'btn-accent'}
                >
                  {current.confirmLabel ?? t.common.ok}
                </button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Interruptor on/off con el estilo de la app (lo usan el lector y los ajustes). */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean
  onChange(v: boolean): void
  label: string
  disabled?: boolean
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-40 ${checked ? 'bg-accent' : 'border border-line-strong bg-hover'}`}
    >
      <span
        className={`absolute top-1/2 size-3.5 -translate-y-1/2 rounded-full transition-all ${
          checked ? 'left-[19px] bg-white' : 'left-[3px] bg-muted'
        }`}
      />
    </button>
  )
}

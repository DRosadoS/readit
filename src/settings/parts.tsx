import type { ReactNode } from 'react'

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-elevated/70">
      <h2 className="px-5 pt-4 pb-1 text-[14px] font-semibold">{title}</h2>
      <div className="divide-y divide-line">{children}</div>
    </section>
  )
}

/** Fila de ajuste: texto a la izquierda y el control a la derecha (o debajo, si `wide`). */
export function Row({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={`px-5 py-3.5 ${wide ? 'space-y-3' : 'flex items-center justify-between gap-6'}`}>
      <div className="min-w-0">
        <div className="text-[13px]">{label}</div>
        {hint && <p className="mt-0.5 text-[12px] leading-snug text-muted">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

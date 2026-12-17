// Shared look of the redesigned app pages (18-01): the card, buttons, filter chips and section titles the Plan page
// introduced, plus the colour roles of run types. Red is for "today/now" and the brand only; quality is purple,
// long runs blue, easy running teal.
import type { RunType } from '@/lib/analytics/run-metrics'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export const CARD = 'rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(16,24,40,0.04),0_4px_16px_-8px_rgba(16,24,40,0.10)]'

export const BTN = 'inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-medium transition hover:bg-muted disabled:pointer-events-none disabled:opacity-50'

export const chip = (on: boolean) => cx(
  'tap inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
  on ? 'border-foreground bg-foreground text-background' : 'border-border bg-card text-muted-foreground hover:text-foreground',
)

export function SectionTitle({ children, aside, as: H = 'h2' }: { children: React.ReactNode; aside?: React.ReactNode; as?: 'h2' | 'h3' }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <H className="text-base font-semibold tracking-tight">{children}</H>
      {aside && <div className="text-sm text-muted-foreground">{aside}</div>}
    </div>
  )
}

/** A card with a title row; the redesigned replacement for `Panel` on pages already moved to the new look. */
export function Section({ title, aside, children, className, id }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx(CARD, 'flex min-w-0 flex-col gap-4 p-5 md:p-6', className)}>
      {title && <SectionTitle aside={aside}>{title}</SectionTitle>}
      {children}
    </section>
  )
}

export type Kind = { color: string; soft: string; text: string }

const TEAL: Kind = { color: 'var(--color-icon-teal)', soft: 'var(--color-background-teal)', text: 'var(--color-text-teal)' }
const BLUE: Kind = { color: 'var(--color-icon-blue)', soft: 'var(--color-background-blue)', text: 'var(--color-text-blue)' }
const PURPLE: Kind = { color: 'var(--color-icon-purple)', soft: 'var(--color-background-purple)', text: 'var(--color-text-purple)' }
const GRAY: Kind = { color: 'var(--color-border-emphasized)', soft: 'var(--color-background-muted)', text: 'var(--color-text-secondary)' }

export const RUN_KIND: Record<RunType, Kind> = {
  Locker: TEAL,
  Regeneration: TEAL,
  Longrun: BLUE,
  Tempo: PURPLE,
  Intervalle: PURPLE,
  Rennen: PURPLE,
  Laufband: GRAY,
}

/** A coloured pill; colours come from theme tokens, so it follows the theme. */
export function Pill({ color, bg, children, className }: { color: string; bg: string; children: React.ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', className)} style={{ background: bg, color }}>
      {children}
    </span>
  )
}

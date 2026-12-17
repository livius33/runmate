import { AlertTriangle, Check, X } from 'lucide-react'
import type { InsightLine, InsightTone } from '@/lib/insights/run'
import { Section } from '@/components/ui/surface'

export const INSIGHT_ICON: Record<InsightTone, { icon: typeof Check; color: string }> = {
  ok: { icon: Check, color: 'var(--color-text-green)' },
  warn: { icon: AlertTriangle, color: 'var(--color-text-yellow)' },
  bad: { icon: X, color: 'var(--color-text-red)' },
}

export function InsightList({ lines }: { lines: { label: string; text: string; tone: InsightTone }[] }) {
  return (
    <ul className="grid gap-2.5 text-sm leading-relaxed">
      {lines.map((l) => {
        const { icon: Icon, color } = INSIGHT_ICON[l.tone]
        return (
          <li key={l.label} className="flex items-start gap-2.5">
            <Icon className="mt-1 h-4 w-4 shrink-0" style={{ color }} aria-hidden />
            <span className="min-w-0"><span className="font-semibold">{l.label}:</span> {l.text}</span>
          </li>
        )
      })}
    </ul>
  )
}

// The run in a few rated sentences: plan, intensity, drift, comparison.
export function RunInsights({ lines, hasMetrics }: { lines: InsightLine[]; hasMetrics: boolean }) {
  return (
    <Section title="Fazit">
      {!hasMetrics
        ? <p className="text-sm text-muted-foreground">Noch keine Detaildaten, erneut synchronisieren.</p>
        : <InsightList lines={lines} />}
    </Section>
  )
}

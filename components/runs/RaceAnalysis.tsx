'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fmtClock, fmtPace } from '@/lib/plan/format'
import type { RaceAnalysisResult } from '@/lib/insights/race-analysis'
import type { PlanKind } from '@/lib/plan/race-day'
import { cn } from '@/lib/utils'
import { Section, chip } from '@/components/ui/surface'
import { InsightList } from './RunInsights'

const km = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })
const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)} ${unit}`

// A marathon against the pacing plan: Fazit lines and one row per section.
export function RaceAnalysis({ runId, initialPlan = 'A' }: { runId: string; initialPlan?: PlanKind }) {
  const [plan, setPlan] = useState<PlanKind>(initialPlan)
  const { data, isLoading, isError, error } = useQuery<RaceAnalysisResult & { plan: PlanKind }>({
    queryKey: ['race-analysis', runId, plan],
    queryFn: async () => {
      const r = await fetch(`/api/running/race-analysis?id=${runId}&plan=${plan}`)
      const d = await r.json()
      if (!r.ok) throw new Error(d.error ?? 'Rennanalyse nicht verfügbar')
      return d
    },
  })

  return (
    <Section title="Rennanalyse" aside={
      <span className="inline-flex gap-1" role="group" aria-label="Plan">
        {(['A', 'B'] as PlanKind[]).map((k) => (
          <button key={k} onClick={() => setPlan(k)} aria-pressed={plan === k}
            className={chip(plan === k)}>
            Plan {k}
          </button>
        ))}
      </span>
    }>
      {isLoading && <div className="h-24 animate-pulse rounded-xl bg-muted" />}
      {isError && <p className="text-sm text-muted-foreground">{(error as Error).message}</p>}
      {data && (
        <>
          <InsightList lines={data.lines} />
          <div className="grid gap-1.5 text-sm tabular-nums">
            {data.sections.map((s) => (
              <div key={s.from} className="grid grid-cols-[5.5rem_1fr_auto] items-baseline gap-x-3 border-t border-border pt-1.5">
                <span className="text-muted-foreground">km {km(s.from)}–{km(s.to)}</span>
                <span>
                  <b>{fmtPace(s.paceS)}</b> <span className="text-muted-foreground">(Plan {fmtPace(s.plannedPaceS)})</span>
                  <span className="block text-xs text-muted-foreground">
                    HF Ø {s.hr ?? '–'}{s.hrCap ? ` / ${s.hrCap}` : ''}{s.overShare != null && s.overShare > 0 ? ` · ${Math.round(s.overShare * 100)} % drüber` : ''}
                  </span>
                </span>
                <span className={cn('text-right text-xs font-medium', s.lostS <= 15 && s.lostS >= -15 && 'text-muted-foreground')} style={s.lostS > 15 ? { color: 'var(--color-text-red)' } : s.lostS < -15 ? { color: 'var(--color-text-green)' } : undefined}>
                  {signed(s.deltaS, 's/km')}<br />{s.lostS > 0 ? `${fmtClock(s.lostS, true).replace(/^0:0?/, '')} verloren` : s.lostS < 0 ? `${fmtClock(-s.lostS, true).replace(/^0:0?/, '')} gewonnen` : 'im Plan'}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </Section>
  )
}

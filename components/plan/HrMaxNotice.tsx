'use client'

// The two HFmax hints (lib/analytics/hrmax-observed.ts): "your HFmax was raised because of your runs" (a note until read)
// and "your runs reach clearly more than your own value" (one-click take-over, never automatic). Reads the profile
// query the settings card shares; renders nothing without a hint.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { HeartPulse } from 'lucide-react'
import type { HrMaxObservation } from '@/lib/analytics/hrmax-observed'
import type { ResolvedProfile } from '@/lib/profile'

export interface HrMaxHints { resolved: ResolvedProfile; hrMaxSuggestion: HrMaxObservation | null; hrMaxNotice: { from: number; to: number; at: string } | null }
type Action = 'accept' | 'dismiss-suggestion' | 'dismiss-notice'

export function HrMaxNotice() {
  const qc = useQueryClient()
  const { data } = useQuery<HrMaxHints>({ queryKey: ['user-profile'], queryFn: () => fetch('/api/profile').then((r) => r.json()) })
  const answer = useMutation({
    mutationFn: async (action: Action) => {
      const r = await fetch('/api/profile/hrmax', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error ?? 'Das hat nicht geklappt.')
      return d as HrMaxHints
    },
    onSuccess: (d, action) => { qc.setQueryData(['user-profile'], d); if (action === 'accept') qc.invalidateQueries() },
  })
  if (!data?.resolved) return null
  const { resolved, hrMaxSuggestion: hint, hrMaxNotice: notice } = data
  // A note about a changed estimate means nothing once the runner has an own value.
  const note = notice && resolved.hrMaxSource !== 'own' ? notice : null
  if (!hint && !note) return null
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 text-sm" aria-live="polite">
      {note && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <HeartPulse className="h-4 w-4 shrink-0 text-brand" aria-hidden />
          <span>
            Deine HFmax wurde auf <b>{note.to}</b> {note.to > note.from ? 'angehoben' : 'gesenkt'} (vorher {note.from}), Zonen angepasst.
            <span className="text-muted-foreground"> Grundlage: deine Läufe der letzten 24 Monate.</span>
          </span>
          <button type="button" disabled={answer.isPending} onClick={() => answer.mutate('dismiss-notice')}
            className="rounded-md bg-secondary px-2.5 py-1 text-xs hover:bg-secondary/80 disabled:opacity-50">Verstanden</button>
        </div>
      )}
      {hint && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <HeartPulse className="h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          <span>
            In deinen Läufen erreichst du <b>{hint.value}</b> (Lauf vom {hint.date.slice(8, 10)}.{hint.date.slice(5, 7)}.{hint.date.slice(0, 4)}) – deutlich über
            deinem eingetragenen Wert {resolved.hrMax}. Übernehmen?
          </span>
          <button type="button" disabled={answer.isPending} onClick={() => answer.mutate('accept')}
            className="rounded-md bg-secondary px-2.5 py-1 text-xs hover:bg-secondary/80 disabled:opacity-50">Übernehmen</button>
          <button type="button" disabled={answer.isPending} onClick={() => answer.mutate('dismiss-suggestion')}
            className="rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:underline disabled:opacity-50">Nicht jetzt</button>
        </div>
      )}
      {answer.isError && <span className="text-xs text-red-400">{(answer.error as Error).message}</span>}
    </section>
  )
}

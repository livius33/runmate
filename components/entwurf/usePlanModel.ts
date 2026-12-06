'use client'

// Plan-page template previews (18-01, temporary): the Plan page's data, read-only, in one hook — the same queries and pure functions
// as app/(dashboard)/plan/page.tsx, without its edits. Removed with the drafts once a layout is chosen.
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns'
import { useToday } from '@/lib/use-today'
import { activeBlock } from '@/lib/plan/blocks'
import { effectiveSessions, type Overrides } from '@/lib/plan/effective'
import { EMPTY_ENGINE, type EngineState } from '@/lib/plan/engine'
import { usePauses } from '@/components/plan/PauseControl'
import { todayInsight } from '@/lib/insights/today'
import { racePrediction } from '@/lib/insights/prediction'
import { raceReadiness } from '@/lib/insights/readiness'
import type { DayActual } from '@/app/api/running/plan-actuals/route'
import type { DatedRun } from '@/lib/plan/pace-check'
import type { PlanSession } from '@/lib/plan/types'

const json = <T,>(url: string, fallback: T) => () => fetch(url).then((r) => (r.ok ? r.json() : fallback)) as Promise<T>

export interface DayRow { date: string; session?: PlanSession; actualKm: number; isToday: boolean; isPast: boolean }

export function usePlanModel() {
  const today = useToday()
  const { data: actualList = [] } = useQuery<DayActual[]>({ queryKey: ['plan-actuals'], queryFn: json('/api/running/plan-actuals', []) })
  const { data: stats } = useQuery<{ acwr?: number; acwrRecent?: (number | null)[] }>({ queryKey: ['running-stats'], queryFn: json('/api/running/stats', {}) })
  const { data: fitness = [] } = useQuery<{ date: string; ctl: number; atl: number; tsb: number }[]>({ queryKey: ['running-fitness'], queryFn: json('/api/running/fitness', []) })
  const { data: overrides = {} } = useQuery<Overrides>({
    queryKey: ['plan-overrides'],
    queryFn: () => fetch('/api/running/plan-overrides').then((r) => r.json()).then((d) => d.overrides ?? {}),
  })
  const { data: engine = EMPTY_ENGINE } = useQuery<EngineState>({ queryKey: ['plan-engine'], queryFn: json('/api/running/plan-engine', EMPTY_ENGINE) })
  const { data: pauses = [] } = usePauses()

  return useMemo(() => {
    const sessions = effectiveSessions(overrides, engine.overrides, { pauses, today })
    const runs: DatedRun[] = actualList.flatMap((a) => a.runs.map((r) => ({ ...r, date: a.date })))
    const tsb = fitness.length ? fitness[fitness.length - 1].tsb : null
    const insight = todayInsight({ today, sessions, manual: overrides, engineLog: engine.log, runs, tsb, acwr: stats?.acwr ?? null, acwrRecent: stats?.acwrRecent })
    const prediction = racePrediction({ today, sessions, runs })
    const readiness = raceReadiness({ today, sessions, runs, prediction, fitness, acwr: stats?.acwr ?? null })
    const block = activeBlock(today)
    const monday = startOfWeek(parseISO(today), { weekStartsOn: 1 })
    const actualKm = new Map(actualList.map((a) => [a.date, a.km]))
    const week: DayRow[] = Array.from({ length: 7 }, (_, i) => {
      const date = format(addDays(monday, i), 'yyyy-MM-dd')
      return { date, session: sessions.find((s) => s.date === date), actualKm: actualKm.get(date) ?? 0, isToday: date === today, isPast: date < today }
    })
    const weekIdx = block.weeks.findIndex((w) => w.start <= today && today <= w.end)
    const plannedKm = week.reduce((a, d) => a + (d.session?.km ?? 0), 0)
    const doneKm = week.reduce((a, d) => a + d.actualKm, 0)
    const daysToRace = differenceInCalendarDays(parseISO(block.race.date), parseISO(today))
    // Per block week: planned km (effective plan) and run km, for the volume chart and the burndown
    const blockWeeks = block.weeks.map((w, i) => {
      const inWeek = (d: string) => w.start <= d && d <= w.end
      const planned = sessions.filter((x) => inWeek(x.date)).reduce((a, x) => a + (x.km ?? 0), 0)
      const done = actualList.filter((a) => inWeek(a.date)).reduce((a, x) => a + x.km, 0)
      return { no: i + 1, kw: w.kw, start: w.start, end: w.end, focus: w.focus, planned, done, past: w.end < today, current: w.start <= today && today <= w.end }
    })
    const blockPlannedToDate = blockWeeks.filter((w) => w.past || w.current).reduce((a, w) => a + w.planned, 0)
    const blockDone = blockWeeks.reduce((a, w) => a + w.done, 0)
    const blockPlanned = blockWeeks.reduce((a, w) => a + w.planned, 0)
    const longest = runs.filter((r) => r.date >= block.weeks[0].start).reduce((a, r) => Math.max(a, r.km), 0)
    const changes = engine.log.filter((c) => c.status !== 'undone').slice().sort((a, b) => b.at.localeCompare(a.at))
    const next = sessions.find((x) => x.date > today && x.type !== 'rest' && !x.paused && (x.km ?? 0) > 0)
    return { today, next, insight, prediction, readiness, race: block.race, week, weekNo: weekIdx + 1, weeks: block.weeks.length,
      plannedKm, doneKm, daysToRace, focus: block.weeks[weekIdx]?.focus,
      blockWeeks, blockPlannedToDate, blockDone, blockPlanned, longest, changes, fitness, tsb, acwr: stats?.acwr ?? null,
      acwrRecent: stats?.acwrRecent ?? [], blockStart: block.weeks[0].start }
  }, [today, actualList, stats, fitness, overrides, engine, pauses])
}

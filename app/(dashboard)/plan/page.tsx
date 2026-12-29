'use client'

import { useRouter } from 'next/navigation'
import { useToday } from '@/lib/use-today'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { activeBlock, hasBlocks, isAfterRace } from '@/lib/plan/blocks'
import { parseGpx, type Course } from '@/lib/plan/course'
import { applyFit } from '@/lib/plan/today-fit'
import { applyMove, effectiveSessions, moveTargets, restoreDay, setDayKm, setZone2, z2State, type Overrides } from '@/lib/plan/effective'
import { format, parseISO } from 'date-fns'
import { de } from 'date-fns/locale'
import { formOf } from '@/lib/analytics/load'
import { planView } from '@/lib/plan/view'
import { CARD, FormPanel, NotesPanel, PlanTop, RacePanel, TodayPanel, WeekStrip, TONE, type TodayActions } from '@/components/plan/PlanOverview'
import { useAppBase } from '@/components/AppBase'
import type { ReadinessTone } from '@/lib/insights/readiness'
import type { DayActual } from '@/app/api/running/plan-actuals/route'
import { TrainingSchedule } from '@/components/plan/TrainingSchedule'
import { CourseMap } from '@/components/plan/CourseMap'
import { RaceStrategy } from '@/components/plan/RaceStrategy'
import { RulesCard } from '@/components/plan/RulesCard'
import { PaceCard } from '@/components/plan/PaceCard'
import { PlanChanges } from '@/components/plan/PlanChanges'
import { EngineSuggestions } from '@/components/plan/EngineSuggestions'
import type { EngineResult } from '@/lib/plan/engine-store'
import { PauseControl, usePauses } from '@/components/plan/PauseControl'
import { CrossTrainingToday, useCrossTraining } from '@/components/plan/CrossTrainingLog'
import { CROSS_SPORTS } from '@/lib/analytics/cross-training'
import { KB, kbDoneDates, syncedThroughOf } from '@/lib/plan/strength'
import { todayLocal } from '@/lib/dates'
import type { SourcesResponse } from '@/lib/sources/types'
import { TodayFeedback } from '@/components/plan/TodayFeedback'
import { NextPlanCard } from '@/components/plan/NextPlan'
import { RaceWeekCard } from '@/components/plan/RaceWeekCard'
import { HrMaxNotice } from '@/components/plan/HrMaxNotice'
import { todayInsight } from '@/lib/insights/today'
import { racePrediction } from '@/lib/insights/prediction'
import { raceReadiness } from '@/lib/insights/readiness'
import { recoveryStatus } from '@/lib/insights/recovery'
import { BASE_NOTE, baseStatus } from '@/lib/insights/base'
import { Card } from '@/components/plan/ui'
import { PredictionCard } from '@/components/plan/PredictionCard'
import { WeekReview } from '@/components/plan/WeekReview'
import type { DatedRun } from '@/lib/plan/pace-check'
import { EMPTY_ENGINE, withoutRebalance, type EngineState } from '@/lib/plan/engine'
import { recoveryDay, type WellnessNight } from '@/lib/analytics/recovery-data'

// A plan edit the server refused, with its reason (shown in the editor instead of "Erneut versuchen").
class Refused extends Error {}

export default function PlanPage() {
  const today = useToday()
  const { readOnly } = useAppBase()
  const [editing, setEditing] = useState(false)

  const { data: actualList = [] } = useQuery<DayActual[]>({
    queryKey: ['plan-actuals'],
    queryFn: () => fetch('/api/running/plan-actuals').then((r) => (r.ok ? r.json() : [])),
  })
  const { data: stats } = useQuery<{ acwr?: number | null; acwrRecent?: (number | null)[] }>({
    queryKey: ['running-stats'],
    queryFn: () => fetch('/api/running/stats').then((r) => r.json()),
  })
  const { data: fitness = [] } = useQuery<{ date: string; ctl: number; atl: number; tsb: number; early?: true }[]>({
    queryKey: ['running-fitness'],
    queryFn: () => fetch('/api/running/fitness').then((r) => r.json()),
    staleTime: 30 * 60 * 1000,
  })
  const { data: course, isLoading: courseLoading } = useQuery<Course | null>({
    queryKey: ['course-gpx', activeBlock(today).race.gpxPath],
    queryFn: async () => {
      const gpx = activeBlock(today).race.gpxPath
      if (!gpx) return null
      const r = await fetch(gpx)
      return r.ok ? parseGpx(await r.text()) : null
    },
    staleTime: Infinity,
  })

  const router = useRouter()
  const qc = useQueryClient()
  const { data: overrides = {} } = useQuery<Overrides>({
    queryKey: ['plan-overrides'],
    queryFn: () => fetch('/api/running/plan-overrides').then((r) => r.json()).then((d) => d.overrides ?? {}),
  })
  // Optimistic: the page updates at once and rolls back if saving fails.
  const save = useMutation({
    mutationFn: async (next: Overrides) => {
      const r = await fetch('/api/running/plan-overrides', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overrides: next }),
      })
      if (r.ok) return
      // A refused edit (400) comes with its reason; anything else is a failed save that a retry may fix.
      const data = r.status === 400 ? await r.json().catch(() => null) : null
      throw typeof data?.error === 'string' ? new Refused(data.error) : new Error('Speichern fehlgeschlagen')
    },
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: ['plan-overrides'] })
      const previous = qc.getQueryData<Overrides>(['plan-overrides'])
      qc.setQueryData(['plan-overrides'], next)
      return { previous }
    },
    onError: (_err, _next, ctx) => qc.setQueryData(['plan-overrides'], ctx?.previous ?? {}),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['plan-overrides'] })
      qc.invalidateQueries({ queryKey: ['running-stats'] })
    },
  })

  // Plan engine: run once when the page opens, then show its changes and log.
  // Without Plus the POST returns suggestions instead of applying them (Phase 4); a refetch keeps the last ones.
  const { data: engine = EMPTY_ENGINE as EngineResult } = useQuery<EngineResult>({
    queryKey: ['plan-engine'],
    queryFn: () => fetch('/api/running/plan-engine').then((r) => (r.ok ? r.json() : EMPTY_ENGINE))
      .then((s: EngineState) => ({ ...s, suggestions: qc.getQueryData<EngineResult>(['plan-engine'])?.suggestions })),
  })
  const ran = useRef(false)
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    fetch('/api/running/plan-engine', { method: 'POST' })
      .then((r) => (r.ok ? r.json() : null))
      .then((s: EngineResult | null) => {
        if (!s) return
        qc.setQueryData(['plan-engine'], s)
        if (s.retuned) { router.refresh(); qc.invalidateQueries() }     // new paces from the first test run
      })
      .catch(() => {})
  }, [qc, router])
  const undo = useMutation({
    mutationFn: async (id: string) => {
      const r = await fetch('/api/running/plan-engine/undo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error ?? 'Zurücknehmen fehlgeschlagen')
      return data as EngineState
    },
    onSuccess: (s) => qc.setQueryData(['plan-engine'], s),
  })
  const decide = useMutation({
    mutationFn: async ({ key, decline }: { key: string; decline: boolean }) => {
      const r = await fetch('/api/running/plan-engine/suggestion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, decline }),
      })
      const data = await r.json()
      if (!r.ok) throw new Error(data.error ?? 'Vorschlag konnte nicht gespeichert werden')
      return data as EngineResult
    },
    onSuccess: (s) => qc.setQueryData(['plan-engine'], s),
  })

  const { data: pauses = [] } = usePauses()
  const pauseInput = useMemo(() => ({ pauses, today }), [pauses, today])
  const sessions = useMemo(() => effectiveSessions(overrides, engine.overrides, pauseInput), [overrides, engine.overrides, pauseInput])
  // What manual edits work on: the plan without the engine's 'Ausgleich' km, so moves never carry them.
  const baseSessions = useMemo(() => effectiveSessions(overrides, withoutRebalance(engine), pauseInput), [overrides, engine, pauseInput])
  // The plan as shown without manual edits: where it differs from the plan file, an edit back at the plan value stays.
  const autoSessions = useMemo(() => effectiveSessions({}, engine.overrides, pauseInput), [engine.overrides, pauseInput])
  // date → reason of the latest active engine change on that day
  const engineNotes = useMemo(() => {
    const m = new Map<string, string>()
    for (const c of engine.log) if (c.status === 'active') for (const d of Object.keys(c.after)) m.set(d, c.reason)
    return m
  }, [engine.log])
  const actuals = useMemo(() => new Map(actualList.map((a) => [a.date, a])), [actualList])
  // Cross-training sessions per day for the week grid pills (08-04)
  const { data: crossList = [] } = useCrossTraining()
  const cross = useMemo(() => {
    const m = new Map<string, { letter: string; label: string; kb: boolean }[]>()
    for (const r of crossList) m.set(r.date, [...(m.get(r.date) ?? []), { letter: CROSS_SPORTS[r.type].letter, label: `${r.label} ${r.minutes} Min.`, kb: KB.doneTypes.includes(r.type) }])
    return m
  }, [crossList])
  // Nights (sleep, HRV, resting HR): nothing is shown without a source that delivers them.
  const { data: wellnessData } = useQuery<{ available: boolean; nights: WellnessNight[] }>({
    queryKey: ['running-wellness'],
    queryFn: () => fetch('/api/running/wellness?days=7').then((r) => (r.ok ? r.json() : { available: false, nights: [] })),
    staleTime: 10 * 60 * 1000,
  })
  const wellness = wellnessData?.available ? wellnessData.nights : undefined
  const recoveryToday = useMemo(() => (wellness ? recoveryDay(wellness, today) : undefined), [wellness, today])
  // Kettlebell markers: done = a Strength or Gym session that day; "ausgelassen" only for days a sync covers.
  const kbDone = useMemo(() => kbDoneDates(crossList), [crossList])
  const { data: sources } = useQuery<SourcesResponse>({
    queryKey: ['sources'],
    queryFn: () => fetch('/api/sources').then((r) => r.json()),
    staleTime: 60_000,
  })
  const syncedThrough = syncedThroughOf(sources?.lastSync, (d) => todayLocal(d))
  const tsb = formOf(fitness.at(-1))
  const runs: DatedRun[] = useMemo(() => actualList.flatMap((a) => a.runs.map((r) => ({ ...r, date: a.date }))), [actualList])
  const insight = useMemo(
    () => todayInsight({ today, sessions, manual: overrides, engineLog: engine.log, runs, tsb, acwr: stats?.acwr ?? null, acwrRecent: stats?.acwrRecent, recovery: recoveryToday }),
    [today, sessions, overrides, engine.log, runs, tsb, stats?.acwr, stats?.acwrRecent, recoveryToday])
  const prediction = useMemo(() => racePrediction({ today, sessions, runs }), [today, sessions, runs])
  const readiness = useMemo(
    () => raceReadiness({ today, sessions, runs, prediction, fitness, acwr: stats?.acwr ?? null, wellness }),
    [today, sessions, runs, prediction, fitness, stats?.acwr, wellness])
  const base = !!activeBlock(today).base                     // rolling base block between goal blocks (07-17)
  const afterRace = isAfterRace(today) && !base
  // Course map, pacing strategy and the race analysis card need the race's GPX; race week works for every block (07-15).
  const race = activeBlock(today).race
  const withCourse = !!race.gpxPath
  const recovery = useMemo(() => recoveryStatus({ today, sessions, runs, fitness, wellness }), [today, sessions, runs, fitness, wellness])
  const baseCard = useMemo(() => baseStatus({ today, sessions, runs }), [today, sessions, runs])

  const actualKm = useMemo(() => new Map(actualList.map((a) => [a.date, a.km])), [actualList])
  const view = useMemo(() => planView({ today, sessions, actualKm }), [today, sessions, actualKm])
  // Today's two quick edits (research 18-01: choose instead of silent changes). Same functions as the week editor.
  const todayActions = useMemo((): TodayActions | undefined => {
    const s = baseSessions.find((x) => x.date === today)
    if ((actualKm.get(today) ?? 0) > 0 || !s || s.paused) return undefined
    // Today was set to rest or shortened by hand: the way back stays, also on a day that is now a rest day.
    const edited = !readOnly && overrides[today] && !overrides[today].strengthOnly
    const restore = edited ? () => save.mutate(restoreDay(overrides, today)) : undefined
    if (s.type === 'rest' || s.type === 'race') return restore ? { restore, busy: save.isPending } : undefined
    const fit: TodayActions['fit'] = { session: s, preview: readOnly, apply: (f) => save.mutate(applyFit(overrides, today, f)) }
    if (readOnly) return { fit }
    const z2 = z2State(s, today, baseSessions) === 'pace'
    const km = s.km ?? 0
    const lighter = z2
      ? { label: 'Locker statt Tempo', run: () => save.mutate(setZone2(overrides, today, baseSessions)) }
      : km >= 6 ? { label: `Kürzer: ${String(Math.round(km * 0.75)).replace('.', ',')} km`, run: () => save.mutate(setDayKm(overrides, today, Math.round(km * 0.75), baseSessions, {}, autoSessions)) } : undefined
    const targets = moveTargets(today, today, baseSessions, actualKm).filter((t) => t.date !== today).slice(0, 5)
      .map((t) => {
        const mode = t.modes.includes('move') ? 'move' : t.modes.includes('swap') ? 'swap' : t.modes[0]
        return { date: t.date, mode, label: `${format(parseISO(t.date), 'EEE d.M.', { locale: de })}${mode === 'swap' ? ' (tauschen)' : mode === 'merge' ? ' (zusammen)' : ''}` }
      })
    return {
      fit, restore, lighter, busy: save.isPending,
      move: { targets, run: (date) => { const t = targets.find((x) => x.date === date)!; save.mutate(applyMove(overrides, today, date, t.mode, today, baseSessions, actualKm, autoSessions)) } },
    }
  }, [readOnly, baseSessions, autoSessions, overrides, today, actualKm, save])

  // Fresh install: no training block yet (no generated block live, no plan file registered).
  if (!hasBlocks()) return (
    <div className="flex flex-col gap-5 pb-10">
      <Card title="Noch kein Trainingsplan">
        <p className="text-sm text-muted-foreground">
          Lege auf der Saison-Seite ein Hauptrennen an und erstelle dafür einen Plan. Danach erscheinen hier Woche,
          heutige Einheit und Rennbereitschaft.
        </p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm font-medium">
          <Link href="/season" className="text-brand hover:underline">Zur Saison →</Link>
          <Link href="/plan/neu" className="text-brand hover:underline">Plan erstellen →</Link>
        </div>
      </Card>
    </div>
  )

  const notes = base ? { title: 'Grundlage', verdict: baseCard.verdict, lines: baseCard.lines, note: BASE_NOTE }
    : afterRace ? { title: 'Erholung', verdict: recovery.verdict, lines: recovery.lines, note: recovery.note }
    : { title: 'Rennbereitschaft', verdict: readiness.verdict, lines: readiness.lines, note: readiness.note }
  const worst = readiness.lines.reduce<ReadinessTone>((a, l) => (TONE[l.tone].rank < TONE[a].rank ? l.tone : a), 'ok')
  const title = base ? 'Grundlage' : afterRace ? `Erholung nach ${race.shortName}` : undefined
  const scheduleProps = { today, actuals, cross, kbDone, syncedThrough, sessions, overrides, baseSessions, autoSessions, engineOverrides: engine.overrides, engineNotes,
    onChange: (next: Overrides) => save.mutate(next), saving: save.isPending, saveError: save.isError,
    saveMessage: save.error instanceof Refused ? save.error.message : undefined, onRetry: () => save.variables && save.mutate(save.variables) }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1180px] flex-col gap-6 pb-10 md:gap-8">
      <PlanTop v={view} title={title} actions={!readOnly && <Link href="/plan/anpassen" className="rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:opacity-90">Plan anpassen</Link>} />
      <HrMaxNotice />
      <NextPlanCard today={today} />
      <RaceWeekCard today={today} />

      <div className={afterRace || base ? 'grid gap-4' : 'grid gap-4 lg:grid-cols-[1.6fr_1fr]'}>
        <TodayPanel v={view} insight={insight} actions={todayActions}>
          <TodayFeedback today={today} sessions={sessions} runs={runs} pauses={pauseInput} />
          <PauseControl today={today} />
          <CrossTrainingToday today={today} />
        </TodayPanel>
        {!afterRace && !base && <RacePanel v={view} race={race} prediction={prediction} verdict={readiness.verdict} worst={worst}
          upcoming={sessions.filter((x) => x.date > today && x.date <= race.date && !x.paused && (x.key || x.type === 'long' || x.type === 'race')).slice(0, 3)} />}
      </div>

      <WeekStrip v={view} editing={editing} onEdit={readOnly ? undefined : () => setEditing(!editing)}>
        <TrainingSchedule {...scheduleProps} />
      </WeekStrip>
      {readOnly && <div className="-mt-2"><details className={`${CARD} p-4 text-sm`}><summary className="cursor-pointer font-medium">Woche im Detail</summary><div className="mt-4"><TrainingSchedule {...scheduleProps} /></div></details></div>}

      {!!engine.suggestions?.length && <EngineSuggestions suggestions={engine.suggestions}
        onDecide={(key, decline) => decide.mutate({ key, decline })} busy={decide.isPending}
        error={decide.isError ? (decide.error as Error).message : null} />}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <FormPanel fitness={fitness} tsb={tsb} acwr={stats?.acwr ?? null} />
        <NotesPanel {...notes} />
      </div>

      {/* Two independent columns (masonry): each card sits right under the one above, so cards of different
          heights leave no gaps. On phones the columns simply stack. */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 lg:flex-[7]">
          {withCourse && <CourseMap race={race} course={course ?? null} status={courseLoading ? 'loading' : course ? 'ready' : 'missing'} />}
          {!afterRace && !base && <PredictionCard prediction={prediction} today={today} />}
          <PlanChanges log={engine.log} onUndo={(id) => undo.mutate(id)} busy={undo.isPending}
            error={undo.isError ? (undo.error as Error).message : null} />
          <WeekReview today={today} sessions={sessions} runs={runs} fitness={fitness} engineLog={engine.log} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:flex-[5]">
          {withCourse && (afterRace
            ? <Card title={`Rennanalyse ${race.shortName}`}>
                <p className="text-sm text-muted-foreground">Dein Rennen gegen den Pacing-Plan, Abschnitt für Abschnitt.</p>
                <Link href="/race" className="mt-3 inline-block text-sm font-medium text-brand hover:underline">Zur Rennanalyse →</Link>
              </Card>
            : <RaceStrategy race={race} course={course ?? null} />)}
          <PaceCard today={today} sessions={sessions} actuals={actuals} />
          <RulesCard today={today} />
        </div>
      </div>
    </div>
  )
}

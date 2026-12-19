'use client'

import { use } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { de } from 'date-fns/locale'
import { ArrowLeft, ExternalLink, RefreshCw } from 'lucide-react'
import { useAppHref } from '@/components/AppBase'
import { BEST_EFFORTS, RUN_TYPES, type RunMetrics, type RunType } from '@/lib/analytics/run-metrics'
import type { RunSummary } from '@/lib/analytics/run-view'
import type { PlanSession } from '@/lib/plan/types'
import { RunTypeTag, fmtClock, fmtNum, fmtPace } from '@/components/runs/format'
import { StreamCharts, type StreamPoint } from '@/components/runs/StreamCharts'
import { RunMap } from '@/components/runs/RunMap'
import { SplitsChart } from '@/components/runs/SplitsChart'
import { ZonesBar } from '@/components/runs/ZonesBar'
import { Comparison, type SimilarRun } from '@/components/runs/Comparison'
import { RunInsights } from '@/components/runs/RunInsights'
import { RaceAnalysis } from '@/components/runs/RaceAnalysis'
import { runInsights } from '@/lib/insights/run'
import { dayLabel } from '@/lib/plan/effective'
import { RunFeedback, type FeedbackValue } from '@/components/runs/RunFeedback'
import { BTN, CARD, Pill, RUN_KIND, Section, cx } from '@/components/ui/surface'

interface RunDetail {
  run: RunSummary
  source: string
  external: { url: string; label: string } | null
  canReload: boolean
  metrics: RunMetrics | null
  planned: PlanSession | null
  plannedDate: string | null
  temperature: number | null
  series: StreamPoint[]
  route: [number, number, number | null][] | null
  similar: SimilarRun[]
  feedback: FeedbackValue
}

const PLAN_TYPE: Record<string, RunType> = {
  easy: 'Locker', recovery: 'Regeneration', tempo: 'Tempo', intervals: 'Intervalle', speed: 'Intervalle', long: 'Longrun', race: 'Rennen',
}

const GOOD = { color: 'var(--color-text-green)', bg: 'var(--color-background-green)' }
const WARN = { color: 'var(--color-text-yellow)', bg: 'var(--color-background-yellow)' }

function Metric({ value, unit, label, sub }: { value: string; unit?: string; label: string; sub?: string }) {
  return (
    <div>
      <div className="flex items-baseline gap-1 tabular-nums">
        <span className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">{value}</span>
        {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
      </div>
      <div className="mt-0.5 text-xs text-muted-foreground">{label}{sub && <span className="tabular-nums"> · {sub}</span>}</div>
    </div>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5 text-sm tabular-nums">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  )
}

export default function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const href = useAppHref()
  const qc = useQueryClient()
  const { data, isLoading, isError } = useQuery<RunDetail>({
    queryKey: ['run', id],
    queryFn: async () => {
      const r = await fetch(`/api/running/runs/${id}`)
      if (!r.ok) throw new Error()
      return r.json()
    },
  })

  const setType = useMutation({
    mutationFn: (runType: RunType | null) =>
      fetch(`/api/running/runs/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ runType }) })
        .then((r) => { if (!r.ok) throw new Error() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['run', id] }); qc.invalidateQueries({ queryKey: ['runs'] }) },
  })
  const reload = useMutation({
    mutationFn: () => fetch(`/api/running/activity/${id}/enrich?force=1`, { method: 'POST' }).then((r) => { if (!r.ok) throw new Error() }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['run', id] }),
  })

  const back = (
    <Link href={href('/running/activities')} className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Alle Läufe
    </Link>
  )

  if (isLoading) return (
    <div className="flex animate-pulse flex-col gap-6">
      {back}
      <div className="h-10 w-72 rounded-lg bg-muted" />
      <div className={cx(CARD, 'h-56')} />
      <div className={cx(CARD, 'h-80')} />
    </div>
  )
  if (isError || !data) return (
    <div className="flex flex-col gap-4">
      {back}
      <p className="text-sm" style={{ color: 'var(--color-text-red)' }}>Dieser Lauf konnte nicht geladen werden.</p>
    </div>
  )

  const { run, metrics: m, planned, plannedDate } = data
  const insights = runInsights({ run, metrics: m, planned, plannedDate, temperature: data.temperature, similar: data.similar })
  const plannedType = planned ? PLAN_TYPE[planned.type] : undefined
  const planMatches = planned && plannedType === run.runType && (!planned.km || Math.abs(run.km - planned.km) <= planned.km * 0.2)
  const steady = run.runType === 'Locker' || run.runType === 'Longrun' || run.runType === 'Regeneration'
  const bests = m ? BEST_EFFORTS.filter((b) => m.best[b.key] != null) : []
  const k = RUN_KIND[run.runType]
  const meta = [
    format(parseISO(run.date), 'yyyy', { locale: de }),
    run.startTime ? `${run.startTime.slice(0, 5)} Uhr` : null,
    data.temperature != null ? `${data.temperature} °C` : null,
    run.name || null,
  ].filter(Boolean).join(' · ')
  const drift = m?.decouplingPct

  return (
    <div className="flex flex-col gap-6 pb-10">
      {back}

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{meta}</p>
          <h1 className="text-3xl font-semibold tracking-[-0.025em] md:text-4xl">{format(parseISO(run.date), 'EEEE, d. MMMM', { locale: de })}</h1>
        </div>
        {(data.external || data.canReload) && (
          <div className="flex flex-wrap gap-2">
            {data.external && (
              <a href={data.external.url} target="_blank" rel="noreferrer" className={BTN}>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden /> {data.external.label}
              </a>
            )}
            {data.canReload && (
              <button onClick={() => reload.mutate()} disabled={reload.isPending} className={BTN}>
                <RefreshCw className={cx('h-3.5 w-3.5', reload.isPending && 'animate-spin')} aria-hidden /> {reload.isPending ? 'Lädt…' : 'Neu laden'}
              </button>
            )}
          </div>
        )}
      </header>
      {reload.isError && <p className="text-sm" style={{ color: 'var(--color-text-red)' }}>Detaildaten konnten nicht geladen werden. Später noch einmal versuchen.</p>}

      {/* The run at a glance: type, the four numbers that matter, the rest as facts, and the plan it answered */}
      <section className={cx(CARD, 'relative flex flex-col overflow-hidden')}>
        <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: k.color }} aria-hidden />
        <div className="space-y-6 p-6 pl-8 md:p-8 md:pl-10">
          <div className="flex flex-wrap items-center gap-2">
            <RunTypeTag type={run.runType} />
            {planned && (
              <Pill color={(planMatches ? GOOD : WARN).color} bg={(planMatches ? GOOD : WARN).bg}>
                {planMatches ? 'Wie geplant' : 'Anders als geplant'}
              </Pill>
            )}
            <label className="sr-only" htmlFor="run-type">Lauftyp korrigieren</label>
            <select id="run-type" value={run.runTypeSource === 'manual' ? run.runType : ''} disabled={setType.isPending}
              onChange={(e) => setType.mutate((e.target.value || null) as RunType | null)}
              className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50">
              <option value="">{run.runTypeSource === 'plan' ? 'Typ aus dem Plan' : 'Typ automatisch erkannt'}</option>
              {RUN_TYPES.map((t) => <option key={t} value={t}>Korrigieren: {t}</option>)}
            </select>
          </div>

          <div className="flex flex-wrap gap-x-10 gap-y-5">
            <Metric value={fmtNum(run.km, 2)} unit="km" label="Distanz" />
            <Metric value={fmtPace(run.paceS)} unit="/km" label="Pace" />
            <Metric value={fmtClock(run.movingS)} label="Zeit in Bewegung" />
            <Metric value={run.hr ? String(run.hr) : '–'} unit={run.hr ? 'bpm' : undefined} label="Ø Herzfrequenz" sub={run.maxHr ? `max ${run.maxHr}` : undefined} />
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4">
            <Fact label="Kadenz" value={run.cadence ? `${run.cadence} spm` : '–'} />
            <Fact label="Höhenmeter" value={run.elevationM != null ? `${run.elevationM} m` : '–'} />
            <Fact label="Effizienz" value={run.effMpb != null ? `${fmtNum(run.effMpb, 2)} m/Schlag` : '–'} />
            {drift != null && <Fact label="Drift" value={`${fmtNum(drift, 1)} %`} />}
          </div>
        </div>

        {planned && (
          <div className="space-y-1 border-t border-border bg-muted/40 px-6 py-3.5 pl-8 text-sm md:px-8 md:pl-10">
            <p>
              <span className="text-muted-foreground">Geplant{plannedDate && plannedDate !== run.date ? ` für ${dayLabel(plannedDate)}` : ''} · </span>
              <span className="font-medium">{planned.title ?? plannedType ?? planned.type}</span>
              <span className="tabular-nums text-muted-foreground">{planned.km ? ` · ${fmtNum(planned.km, 1)} km` : ''}{planned.pace ? ` @ ${planned.pace}` : ''}</span>
            </p>
            {planned.notes && <p className="text-muted-foreground">{planned.notes}</p>}
          </div>
        )}
      </section>

      {!m && (
        <p className="rounded-xl bg-muted px-4 py-3 text-sm">Für diesen Lauf fehlen noch die Detaildaten.{data.canReload && ' „Neu laden“ holt sie von der Quelle.'}</p>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7"><RunInsights lines={insights} hasMetrics={!!m} /></div>
        <Section title="Wie war’s?" aside="fließt in „Plan anpassen“ ein" className="lg:col-span-5">
          <RunFeedback id={run.id} value={data.feedback} title={null} onSaved={() => ['run-feedback', 'workshop'].forEach((key) => qc.invalidateQueries({ queryKey: [key] }))} />
        </Section>
      </div>

      {run.km >= 41 && <RaceAnalysis runId={run.id} />}

      <div className="grid gap-6 lg:grid-cols-12">
        <Section title="Verlauf" aside="über die Distanz" className="lg:col-span-7">
          <StreamCharts points={data.series} />
        </Section>
        <Section title="Strecke" aside="gefärbt nach Tempo" className="lg:col-span-5">
          {data.route && data.route.length > 1 ? <RunMap route={data.route} /> : <p className="text-sm text-muted-foreground">Keine GPS-Daten (z. B. Laufband).</p>}
        </Section>

        <Section title="Kilometer" aside="Balken = Tempo, höher ist schneller" className="lg:col-span-7">
          <SplitsChart splits={m?.splits ?? []} />
        </Section>
        <div className="flex flex-col gap-6 lg:col-span-5">
          <Section title="Herzfrequenz" aside="Zeit in Zonen">
            <ZonesBar seconds={m?.zonesS ?? []} />
            {drift != null && (
              <p className="rounded-xl px-3.5 py-2.5 text-sm leading-relaxed" style={{ background: (drift < 5 ? GOOD : WARN).bg }}>
                <span className="font-semibold">Drift {fmtNum(drift, 1)} %.</span>{' '}
                {steady
                  ? drift < 5
                    ? 'Puls und Tempo blieben bis zum Ende im Gleichgewicht: aerob stabil.'
                    : `In der zweiten Hälfte brauchtest du mehr Puls für dasselbe Tempo.${data.temperature != null && data.temperature >= 22 ? ` Bei ${data.temperature} °C ist das normal.` : ''}`
                  : 'Bei Tempo- und Intervalleinheiten wenig aussagekräftig.'}
              </p>
            )}
          </Section>
          {bests.length > 0 && (
            <Section title="Schnellste Abschnitte" aside="in diesem Lauf">
              <ul className="divide-y divide-border text-sm tabular-nums">
                {bests.map((b) => (
                  <li key={b.key} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <span>{b.label}</span>
                    <span><span className="font-semibold">{fmtClock(m!.best[b.key]!)}</span> <span className="text-muted-foreground">{fmtPace(m!.best[b.key]! / (b.m / 1000))} /km</span></span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        <Section title={`Im Vergleich: deine ${run.runType}-Läufe`} className="lg:col-span-12">
          <Comparison runId={run.id} runType={run.runType} km={run.km} similar={data.similar} />
        </Section>
      </div>
    </div>
  )
}

'use client'

// The Plan page's overview (18-01): header with the block timeline, today (with "Leichter" / "Verschieben"), the race
// countdown with the prediction range, the week as a day strip, form and notes. One surface language: white cards with
// one radius; red only for today/now; session kinds teal / violet / blue; status colours only for status.
import { useState } from 'react'
import Link from 'next/link'
import { format, parseISO, differenceInCalendarDays } from 'date-fns'
import { de } from 'date-fns/locale'
import { Dumbbell, Moon } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmtClock, fmtKm } from '@/lib/plan/format'
import { blockPhases, type DayRow, type PlanView } from '@/lib/plan/view'
import type { PlanSession } from '@/lib/plan/types'
import type { TodayInsight } from '@/lib/insights/today'
import type { RacePrediction } from '@/lib/insights/prediction'
import type { ReadinessLine, ReadinessTone } from '@/lib/insights/readiness'
import type { RaceInfo } from '@/lib/plan/types'
import { TYPE_LABEL } from './ui'
import { TodayFit } from './TodayFit'
import { WatchWorkout } from './WatchWorkout'
import type { TodayFit as TodayFitResult } from '@/lib/plan/today-fit'

const day = (d: string, f: string) => format(parseISO(d), f, { locale: de })
const km1 = (n: number) => fmtKm(Math.round(n * 10) / 10)
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export const CARD = 'rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(16,24,40,0.04),0_4px_16px_-8px_rgba(16,24,40,0.10)]'

type Kind = { label: string; color: string; soft: string }
export function kind(s?: PlanSession): Kind {
  if (!s || s.type === 'rest') return { label: 'Ruhetag', color: 'var(--color-border-emphasized)', soft: 'var(--color-background-muted)' }
  if (s.type === 'long') return { label: TYPE_LABEL.long, color: 'var(--color-icon-blue)', soft: 'var(--color-background-blue)' }
  if (s.type === 'tempo' || s.type === 'intervals' || s.type === 'race' || s.key) return { label: TYPE_LABEL[s.type], color: 'var(--color-icon-purple)', soft: 'var(--color-background-purple)' }
  return { label: TYPE_LABEL[s.type], color: 'var(--color-icon-teal)', soft: 'var(--color-background-teal)' }
}
const NOW = 'var(--color-icon-red)'

export const TONE: Record<ReadinessTone, { bg: string; fg: string; label: string; rank: number }> = {
  bad: { bg: 'var(--color-background-red)', fg: 'var(--color-text-red)', label: 'Kritisch', rank: 0 },
  warn: { bg: 'var(--color-background-yellow)', fg: 'var(--color-text-yellow)', label: 'Beobachten', rank: 1 },
  open: { bg: 'var(--color-background-gray)', fg: 'var(--color-text-secondary)', label: 'Offen', rank: 2 },
  ok: { bg: 'var(--color-background-green)', fg: 'var(--color-text-green)', label: 'Gut', rank: 3 },
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="text-base font-semibold tracking-tight">{children}</h2>
      {aside && <div className="text-sm text-muted-foreground">{aside}</div>}
    </div>
  )
}

function Pill({ color, bg, children }: { color: string; bg: string; children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: bg, color }}>{children}</span>
}

const BTN = 'inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-medium transition hover:bg-muted disabled:pointer-events-none disabled:opacity-50'

// ── header + block timeline ────────────────────────────────────────────────────────────────────────────────────
export function PlanTop({ v, title, actions }: { v: PlanView; title?: React.ReactNode; actions?: React.ReactNode }) {
  const phases = blockPhases(v.blockWeeks)
  const total = Math.max(1, v.blockWeeks.length * 7)
  const todayPct = Math.min(100, Math.max(0, (differenceInCalendarDays(parseISO(v.today), parseISO(v.blockStart)) / total) * 100))
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{day(v.today, 'EEEE, d. MMMM')}</p>
          <h1 className="text-3xl font-semibold tracking-[-0.025em] md:text-4xl">
            {title ?? (v.weekNo > 0 ? <>Woche {v.weekNo} <span className="text-muted-foreground">von {v.weeks}</span></> : 'Dein Plan')}
          </h1>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {phases.length > 1 && (
        <div className="relative flex gap-1" role="img" aria-label={`Trainingsblock: ${phases.map((p) => p.name).join(', ')}; aktuell ${phases.find((p) => p.state === 'now')?.name ?? ''}`}>
          {phases.map((p, i) => (
            <div key={i} style={{ flexGrow: p.weeks }} className="min-w-0 basis-0 space-y-2">
              <div className={cx('h-1 rounded-full', p.state === 'next' ? 'bg-border' : 'bg-foreground')} />
              <div className={cx('truncate text-xs', p.state === 'now' ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{p.name}</div>
            </div>
          ))}
          <div className="pointer-events-none absolute -top-[5px] h-3.5 w-3.5 -translate-x-1/2 rounded-full border-[3px] border-background" style={{ left: `${todayPct}%`, background: NOW }} />
        </div>
      )}
    </div>
  )
}

// ── today ──────────────────────────────────────────────────────────────────────────────────────────────────────
function Metric({ value, unit, label }: { value: string; unit: string; label: string }) {
  return (
    <div>
      <div className="flex items-baseline gap-1 tabular-nums">
        <span className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">{value}</span>
        <span className="text-sm text-muted-foreground">{unit}</span>
      </div>
      <div className="mt-0.5 text-xs text-muted-foreground">{label}</div>
    </div>
  )
}

export interface TodayActions {
  lighter?: { label: string; run: () => void }        // Zone 2 instead of the quality part, or 25 % shorter
  move?: { targets: { date: string; label: string }[]; run: (date: string) => void }
  fit?: { session: PlanSession; preview?: boolean; apply: (fit: TodayFitResult) => void }   // time, body, heat (TodayFit.tsx)
  restore?: () => void                                // today carries a manual edit: back to the plan
  busy?: boolean
}

export function TodayPanel({ v, insight, actions, children }: { v: PlanView; insight: TodayInsight; actions?: TodayActions; children?: React.ReactNode }) {
  const s = insight.session
  const rest = !s || s.type === 'rest'
  const k = kind(s)
  const hr = insight.targets.find((t) => /HF/.test(t))?.replace(/^HF\s*/, '')
  const pace = s?.pace ?? insight.targets.find((t) => /\/km/.test(t))?.match(/\d+:\d{2}/)?.[0]
  const others = insight.targets.filter((t) => !/HF|\/km/.test(t))
  const [open, setOpen] = useState<'fit' | 'move' | null>(null)
  const toggle = (x: 'fit' | 'move') => setOpen(open === x ? null : x)
  const nk = kind(v.next)
  return (
    <section className={cx(CARD, 'relative flex flex-col overflow-hidden')}>
      <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: k.color }} />
      <div className="flex-1 space-y-5 p-6 pl-8 md:p-8 md:pl-10">
        <div className="flex flex-wrap items-center gap-2">
          <Pill color={NOW} bg="var(--color-background-red)"><span className="h-1.5 w-1.5 rounded-full" style={{ background: NOW }} />Heute</Pill>
          {!rest && <Pill color={k.color} bg={k.soft}>{k.label}</Pill>}
          {others.map((t) => <Pill key={t} color="var(--color-text-secondary)" bg="var(--color-background-muted)">{t}</Pill>)}
        </div>
        <h2 className="text-4xl font-semibold leading-none tracking-[-0.035em] md:text-5xl">{rest ? 'Ruhetag' : s!.title}</h2>
        {!rest && (
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            {s!.km != null && <Metric value={km1(s!.km)} unit="km" label="Distanz" />}
            {pace && <Metric value={pace} unit="/km" label="Pace" />}
            {hr && <Metric value={hr} unit="bpm" label="Herzfrequenz" />}
          </div>
        )}
        <div className="max-w-2xl space-y-2">
          <p className="text-base font-medium leading-relaxed">{insight.advice}</p>
          {s?.notes && <p className="text-sm leading-relaxed text-muted-foreground">{s.notes}</p>}
          {insight.hint && <p className="text-sm" style={{ color: 'var(--color-text-yellow)' }}>{insight.hint}</p>}
          {insight.caution && <p className="text-sm text-muted-foreground">{insight.caution}</p>}
          {insight.why.length > 0 && <p className="text-sm text-muted-foreground"><span className="font-medium text-foreground">Warum: </span>{insight.why.join(' · ')}</p>}
          {insight.strength && <p className="flex items-center gap-1.5 text-sm"><Dumbbell className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />{insight.strength}</p>}
          {insight.yesterday && <p className="text-sm text-muted-foreground">{insight.yesterday}</p>}
          {insight.night && (
            <p className="flex items-start gap-1.5 text-sm tabular-nums text-muted-foreground">
              <Moon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              {insight.night.muted ? insight.night.text : <span>Letzte Nacht: {insight.night.parts.map((p, i) => (
                <span key={p.text}>{i > 0 && ' · '}<span className={p.flagged ? 'font-medium text-foreground' : undefined}>{p.text}</span></span>
              ))}</span>}
            </p>
          )}
        </div>
        {((!rest && actions) || actions?.restore) && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {actions.fit && <button className={cx(BTN, open === 'fit' && 'bg-muted')} aria-expanded={open === 'fit'} onClick={() => toggle('fit')}>Heute anpassen</button>}
              {actions.lighter && <button className={BTN} disabled={actions.busy} onClick={actions.lighter.run}>{actions.lighter.label}</button>}
              {actions.move && actions.move.targets.length > 0 && (
                <button className={cx(BTN, open === 'move' && 'bg-muted')} disabled={actions.busy} aria-expanded={open === 'move'} onClick={() => toggle('move')}>Verschieben</button>
              )}
              {actions.restore && <button className={BTN} disabled={actions.busy} onClick={actions.restore}>Zurück zum Plan</button>}
              {!rest && <WatchWorkout session={s!} className={BTN} />}
            </div>
            {open === 'fit' && actions.fit && (
              <TodayFit session={actions.fit.session} preview={actions.fit.preview} busy={actions.busy} onApply={(f) => { actions.fit!.apply(f); setOpen(null) }} />
            )}
            {open === 'move' && actions.move && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">Auf</span>
                {actions.move.targets.map((t) => (
                  <button key={t.date} className={BTN} disabled={actions.busy} onClick={() => { actions.move!.run(t.date); setOpen(null) }}>{t.label}</button>
                ))}
              </div>
            )}
          </div>
        )}
        {children && <div className="space-y-3 border-t border-border pt-4 empty:hidden">{children}</div>}
      </div>
      {v.next && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border bg-muted/40 px-6 py-3.5 pl-8 text-sm md:px-8 md:pl-10">
          <span className="text-muted-foreground">Als Nächstes · {day(v.next.date, 'EEEE')}</span>
          <span className="flex items-center gap-2 font-medium">
            <span className="h-2 w-2 rounded-full" style={{ background: nk.color }} />
            {v.next.title}{v.next.km ? <span className="tabular-nums text-muted-foreground">{km1(v.next.km)} km</span> : null}
          </span>
        </div>
      )}
    </section>
  )
}

// ── race ───────────────────────────────────────────────────────────────────────────────────────────────────────
export function RacePanel({ v, race, prediction, verdict, worst, upcoming = [] }: { v: PlanView; race: RaceInfo; prediction: RacePrediction; verdict: string; worst: ReadinessTone; upcoming?: PlanSession[] }) {
  const { timeS: pred, lowS, highS } = prediction
  const goal = race.goalS
  const lo = Math.min(goal, lowS ?? goal) - 120, hi = Math.max(goal, highS ?? goal) + 120
  const pos = (t: number) => `${Math.min(100, Math.max(0, ((t - lo) / (hi - lo)) * 100))}%`
  const t = TONE[worst]
  const range = lowS && highS && highS - lowS >= 30
  return (
    <section className={cx(CARD, 'flex flex-col gap-6 p-6 md:p-8')}>
      <div className="space-y-1">
        <SectionTitle aside={day(race.date, 'd. MMM yyyy')}>{race.name}</SectionTitle>
        <div className="flex items-baseline gap-2 pt-2">
          <span className="text-6xl font-semibold tabular-nums tracking-[-0.05em]">{Math.max(0, v.daysToRace)}</span>
          <span className="text-base text-muted-foreground">{v.daysToRace === 1 ? 'Tag' : 'Tage'} bis zum Start</span>
        </div>
      </div>
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-muted-foreground">Prognose</span>
          <span className="text-2xl font-semibold tabular-nums tracking-tight">
            {range ? <>{fmtClock(lowS!)}<span className="text-muted-foreground">–</span>{fmtClock(highS!)}</> : pred ? fmtClock(pred, true) : '–'}
          </span>
        </div>
        {pred && (
          <div className="relative h-6" role="img" aria-label={`Prognose ${range ? `${fmtClock(lowS!)} bis ${fmtClock(highS!)}` : fmtClock(pred, true)}, Ziel ${fmtClock(goal, true)}`}>
            <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-muted" />
            {range && <div className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-foreground/20" style={{ left: pos(lowS!), right: `calc(100% - ${pos(highS!)})` }} />}
            <div className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 rounded bg-foreground" style={{ left: pos(goal) }} />
            <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground" style={{ left: pos(pred) }} />
          </div>
        )}
        <div className="flex justify-between gap-3 text-xs text-muted-foreground">
          <span>Ziel {fmtClock(goal, true)}</span>
          {pred && <span className="tabular-nums">wahrscheinlich {fmtClock(pred, true)}</span>}
        </div>
        {prediction.text && <p className="text-xs leading-snug text-muted-foreground">{prediction.text}</p>}
      </div>
      {upcoming.length > 0 && (
        <div className="flex-1 space-y-2">
          <div className="text-xs font-medium text-muted-foreground">Wichtige Einheiten bis zum Start</div>
          <ul className="space-y-1.5">
            {upcoming.map((u) => {
              const uk = kind(u)
              return (
                <li key={u.date} className="flex items-center gap-2.5 text-sm">
                  <span className="w-[4.5rem] shrink-0 whitespace-nowrap tabular-nums text-muted-foreground">{day(u.date, 'EEEEEE d.M.')}</span>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: uk.color }} />
                  <span className="min-w-0 flex-1 truncate">{u.title}</span>
                  {u.km ? <span className="tabular-nums text-muted-foreground">{km1(u.km)} km</span> : null}
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-4">
        <span className="text-sm text-muted-foreground">Rennbereitschaft</span>
        <Pill color={t.fg} bg={t.bg}>{verdict}</Pill>
      </div>
    </section>
  )
}

// ── week ───────────────────────────────────────────────────────────────────────────────────────────────────────
export function WeekStrip({ v, editing, onEdit, children }: { v: PlanView; editing?: boolean; onEdit?: () => void; children?: React.ReactNode }) {
  const max = Math.max(1, ...v.week.map((d) => Math.max(d.session?.km ?? 0, d.actualKm)))
  const pct = v.plannedKm > 0 ? Math.min(100, (v.doneKm / v.plannedKm) * 100) : 0
  return (
    <section className={cx(CARD, 'space-y-5 p-6 md:p-8')}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 className="text-base font-semibold tracking-tight">
          Diese Woche{v.focus ? <span className="font-normal text-muted-foreground"> · {v.focus}</span> : null}
        </h2>
        <div className="flex items-center gap-4">
          <span className="text-sm tabular-nums text-muted-foreground"><span className="font-semibold text-foreground">{km1(v.doneKm)}</span> von {km1(v.plannedKm)} km</span>
          {onEdit && <button className={BTN} onClick={onEdit} aria-expanded={editing}>{editing ? 'Fertig' : 'Bearbeiten'}</button>}
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} /></div>
      {editing ? children : (
        <div className="-mx-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <ol className="grid min-w-[620px] grid-cols-7 gap-2">
            {v.week.map((d) => <DayCol key={d.date} d={d} max={max} />)}
          </ol>
        </div>
      )}
    </section>
  )
}

function DayCol({ d, max }: { d: DayRow; max: number }) {
  const s = d.session
  const rest = !s || s.type === 'rest' || s.paused
  const k = kind(s)
  const planned = s?.km ?? 0
  const done = d.actualKm > 0
  const missed = d.isPast && !done && !rest
  const h = (x: number) => `${Math.max(8, (x / max) * 100)}%`
  return (
    <li className={cx('flex flex-col gap-3 rounded-xl p-3', d.isToday ? 'bg-card ring-2' : 'bg-muted/40')} style={d.isToday ? { ['--tw-ring-color' as string]: NOW } : undefined}
      aria-label={`${day(d.date, 'EEEE d.M.')}: ${rest ? (s?.paused ? 'Pause' : 'Ruhetag') : `${s!.title}, ${km1(planned)} km geplant`}${done ? `, ${km1(d.actualKm)} km gelaufen` : missed ? ', ausgelassen' : ''}`}>
      <div className="flex items-baseline gap-1.5 text-xs">
        <span className="font-semibold" style={d.isToday ? { color: NOW } : undefined}>{d.isToday ? 'Heute' : day(d.date, 'EEEEEE')}</span>
        <span className="tabular-nums text-muted-foreground">{day(d.date, 'd.M.')}</span>
      </div>
      <div className="relative h-28" aria-hidden="true">
        {rest && !done ? (
          <div className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-border" />
        ) : (
          <>
            {!rest && <div className="absolute inset-x-0 bottom-0 rounded-lg border-[1.5px]" style={{ height: h(planned), borderColor: k.color, background: k.soft }} />}
            {done && <div className="absolute inset-x-0 bottom-0 rounded-lg" style={{ height: h(d.actualKm), background: rest ? 'var(--color-icon-teal)' : k.color }} />}
          </>
        )}
      </div>
      <div className="space-y-0.5">
        <div className={cx('truncate text-sm font-medium', rest && 'text-muted-foreground')}>{rest ? (s?.paused ? 'Pause' : 'Ruhetag') : s!.title}</div>
        <div className="text-xs tabular-nums text-muted-foreground">
          {done ? <>{km1(d.actualKm)} km <span style={{ color: 'var(--color-success)' }}>✓</span></> : rest ? ' ' : missed ? <span style={{ color: 'var(--color-text-red)' }}>ausgelassen</span> : `${km1(planned)} km geplant`}
        </div>
      </div>
    </li>
  )
}

// ── form + notes ───────────────────────────────────────────────────────────────────────────────────────────────
export function FormPanel({ fitness, tsb, acwr }: { fitness: { date: string; ctl: number }[]; tsb: number | null; acwr: number | null }) {
  const data = fitness.slice(-84).map((f) => ({ date: f.date, ctl: Math.round(f.ctl) }))
  const first = data[0]?.ctl ?? 0, last = data[data.length - 1]?.ctl ?? 0
  const stats: [string, string, string][] = [
    ['Fitness', data.length ? String(last) : '–', data.length ? `${last - first >= 0 ? '+' : ''}${last - first} in 12 Wochen` : 'noch keine Läufe'],
    ['Form', tsb == null ? '–' : `${tsb > 0 ? '+' : ''}${Math.round(tsb)}`, 'Fitness minus Ermüdung'],
    ['Belastung', acwr == null ? '–' : acwr.toFixed(2).replace('.', ','), 'gut: 0,8 – 1,3'],
  ]
  return (
    <section className={cx(CARD, 'flex h-full flex-col gap-6 p-6 md:p-8')}>
      <SectionTitle aside={<Link href="/running" className="hover:text-foreground">Analyse →</Link>}>Form</SectionTitle>
      <div className="grid grid-cols-3 gap-4">
        {stats.map(([l, val, sub]) => (
          <div key={l} className="min-w-0">
            <div className="text-sm text-muted-foreground">{l}</div>
            <div className="text-3xl font-semibold tabular-nums tracking-[-0.03em]">{val}</div>
            <div className="text-xs text-muted-foreground">{sub}</div>
          </div>
        ))}
      </div>
      {data.length > 1 && (
        <div className="min-h-[180px] flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} accessibilityLayer>
              <defs>
                <linearGradient id="ctlFill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-icon-blue)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="var(--color-icon-blue)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" tickFormatter={(d) => day(d, 'd. MMM')} tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} tickLine={false} axisLine={false} minTickGap={60} />
              <YAxis hide domain={['dataMin - 5', 'dataMax + 5']} />
              <Tooltip cursor={{ stroke: 'var(--color-border-emphasized)' }} content={({ active, payload }) => active && payload?.[0] ? (
                <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg">
                  <div className="text-muted-foreground">{day(payload[0].payload.date, 'EEE d. MMMM')}</div>
                  <div className="font-semibold tabular-nums">Fitness {payload[0].value}</div>
                </div>
              ) : null} />
              <Area type="monotone" dataKey="ctl" name="Fitness" stroke="var(--color-icon-blue)" strokeWidth={2} fill="url(#ctlFill)" isAnimationActive={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--color-background-card)' }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

export function NotesPanel({ title, verdict, lines, note, footer }: { title: string; verdict: string; lines: ReadinessLine[]; note?: string; footer?: React.ReactNode }) {
  const [all, setAll] = useState(false)
  const sorted = [...lines].sort((a, b) => TONE[a.tone].rank - TONE[b.tone].rank)
  const open = sorted.filter((l) => l.tone !== 'ok').length
  const shown = all ? sorted : sorted.slice(0, 3)
  return (
    <section className={cx(CARD, 'flex h-full flex-col gap-4 p-6 md:p-8')}>
      <SectionTitle aside={open ? `${open} offen` : verdict}>{title}</SectionTitle>
      <ul className="flex-1 divide-y divide-border">
        {shown.map((l) => (
          <li key={l.label} className="space-y-1 py-3 first:pt-0">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium">{l.label}</span>
              <Pill color={TONE[l.tone].fg} bg={TONE[l.tone].bg}>{TONE[l.tone].label}</Pill>
            </div>
            <p className="text-sm leading-snug text-muted-foreground">{l.text}</p>
          </li>
        ))}
      </ul>
      {sorted.length > 3 && (
        <button onClick={() => setAll(!all)} className={cx(BTN, 'self-start')}>{all ? 'Weniger anzeigen' : `Alle ${sorted.length} anzeigen`}</button>
      )}
      {note && <p className="text-xs leading-snug text-muted-foreground">{note}</p>}
      {footer}
    </section>
  )
}


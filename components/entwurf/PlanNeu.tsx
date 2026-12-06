'use client'

// Plan page, design pass "Neu" v2 (18-01, temporary preview). One light surface language: white cards with one radius,
// fixed colour roles (red = today/now only; session kinds teal / violet / blue; status colours only for status),
// sentence-case headings, the app font everywhere.
import { useState } from 'react'
import { format, parseISO, differenceInCalendarDays } from 'date-fns'
import { de } from 'date-fns/locale'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmtClock, fmtKm } from '@/lib/plan/format'
import { TYPE_LABEL } from '@/components/plan/ui'
import type { PlanSession } from '@/lib/plan/types'
import type { ReadinessTone } from '@/lib/insights/readiness'
import { usePlanModel, type DayRow } from './usePlanModel'

type M = ReturnType<typeof usePlanModel>

const day = (d: string, f: string) => format(parseISO(d), f, { locale: de })
const km1 = (n: number) => fmtKm(Math.round(n * 10) / 10)
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// One surface for every section.
const CARD = 'rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgba(16,24,40,0.04),0_4px_16px_-8px_rgba(16,24,40,0.10)]'

// Colour roles. Session kinds carry identity; red is reserved for "today / now".
type Kind = { label: string; color: string; soft: string }
const EASY: Kind = { label: 'Locker', color: 'var(--color-icon-teal)', soft: 'var(--color-background-teal)' }
const QUALITY: Kind = { label: 'Qualität', color: 'var(--color-icon-purple)', soft: 'var(--color-background-purple)' }
const LONG: Kind = { label: 'Longrun', color: 'var(--color-icon-blue)', soft: 'var(--color-background-blue)' }
const REST: Kind = { label: 'Ruhetag', color: 'var(--color-border-emphasized)', soft: 'var(--color-background-muted)' }
function kind(s?: PlanSession): Kind {
  if (!s || s.type === 'rest') return REST
  if (s.type === 'long') return { ...LONG, label: TYPE_LABEL.long }
  if (s.type === 'tempo' || s.type === 'intervals' || s.type === 'race' || s.key) return { ...QUALITY, label: TYPE_LABEL[s.type] }
  return { ...EASY, label: TYPE_LABEL[s.type] }
}
const NOW = 'var(--color-icon-red)'

const TONE: Record<ReadinessTone, { color: string; bg: string; fg: string; label: string; rank: number }> = {
  bad: { color: 'var(--color-error)', bg: 'var(--color-background-red)', fg: 'var(--color-text-red)', label: 'Kritisch', rank: 0 },
  warn: { color: 'var(--color-warning)', bg: 'var(--color-background-yellow)', fg: 'var(--color-text-yellow)', label: 'Beobachten', rank: 1 },
  open: { color: 'var(--color-border-emphasized)', bg: 'var(--color-background-gray)', fg: 'var(--color-text-secondary)', label: 'Offen', rank: 2 },
  ok: { color: 'var(--color-success)', bg: 'var(--color-background-green)', fg: 'var(--color-text-green)', label: 'Gut', rank: 3 },
}

function Title({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="text-base font-semibold tracking-tight">{children}</h2>
      {aside && <div className="text-sm text-muted-foreground">{aside}</div>}
    </div>
  )
}

function Pill({ color, bg, children }: { color: string; bg: string; children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: bg, color }}>{children}</span>
}

// ── header + block timeline ────────────────────────────────────────────────────────────────────────────────────
function Header({ m }: { m: M }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">{day(m.today, 'EEEE, d. MMMM')}</p>
        <h1 className="text-3xl font-semibold tracking-[-0.025em] md:text-4xl">
          Woche {m.weekNo} <span className="text-muted-foreground">von {m.weeks}</span>
        </h1>
      </div>
      <div className="flex gap-2">
        <a className="rounded-full border border-border bg-card px-4 py-2 text-sm font-medium transition hover:bg-muted" href="#">Krank / Pause</a>
        <a className="rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:opacity-90" href="/demo/plan/anpassen">Plan anpassen</a>
      </div>
    </header>
  )
}

function BlockTimeline({ m }: { m: M }) {
  const phases: { name: string; weeks: number; state: 'done' | 'now' | 'next' }[] = []
  for (const w of m.blockWeeks) {
    const name = w.focus.split(/[:·(]/)[0].replace(/\s*\d\/\d$/, '').trim()
    const state = w.past ? 'done' : w.current ? 'now' : 'next'
    const last = phases[phases.length - 1]
    if (last && last.name === name) { last.weeks++; if (state === 'now' || (state === 'next' && last.state === 'done')) last.state = 'now' }
    else phases.push({ name, weeks: 1, state })
  }
  const total = m.blockWeeks.length * 7
  const todayPct = Math.min(100, Math.max(0, (differenceInCalendarDays(parseISO(m.today), parseISO(m.blockStart)) / total) * 100))
  return (
    <div className="relative flex gap-1">
      {phases.map((p, i) => (
        <div key={i} style={{ flexGrow: p.weeks }} className="min-w-0 basis-0 space-y-2">
          <div className={cx('h-1 rounded-full', p.state === 'next' ? 'bg-border' : 'bg-foreground')} />
          <div className={cx('truncate text-xs', p.state === 'now' ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{p.name}</div>
        </div>
      ))}
      <div className="pointer-events-none absolute -top-[5px] h-3.5 w-3.5 -translate-x-1/2 rounded-full border-[3px] border-background" style={{ left: `${todayPct}%`, background: NOW }} aria-label="heute" />
    </div>
  )
}

// ── today + race ───────────────────────────────────────────────────────────────────────────────────────────────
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

function Today({ m }: { m: M }) {
  const s = m.insight.session
  const rest = !s || s.type === 'rest'
  const k = kind(s)
  const hr = m.insight.targets.find((t) => /HF/.test(t))?.replace(/^HF\s*/, '')
  const pace = s?.pace ?? m.insight.targets.find((t) => /\/km/.test(t))?.match(/\d+:\d{2}/)?.[0]
  const nk = kind(m.next ?? undefined)
  return (
    <section className={cx(CARD, 'relative flex flex-col overflow-hidden')}>
      <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: k.color }} />
      <div className="flex-1 space-y-6 p-6 pl-8 md:p-8 md:pl-10">
        <div className="flex items-center gap-2">
          <Pill color={NOW} bg="var(--color-background-red)"><span className="h-1.5 w-1.5 rounded-full" style={{ background: NOW }} />Heute</Pill>
          {!rest && <Pill color={k.color} bg={k.soft}>{k.label}</Pill>}
        </div>
        <h2 className="text-4xl font-semibold leading-none tracking-[-0.035em] md:text-5xl">{rest ? 'Ruhetag' : s!.title}</h2>
        {!rest && (
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            {s!.km != null && <Metric value={km1(s!.km)} unit="km" label="Distanz" />}
            {pace && <Metric value={pace} unit="/km" label="Pace" />}
            {hr && <Metric value={hr} unit="bpm" label="Herzfrequenz" />}
          </div>
        )}
        <p className="max-w-xl text-base leading-relaxed text-muted-foreground">{m.insight.advice}</p>
      </div>
      {m.next && (
        <div className="flex items-center justify-between gap-4 border-t border-border bg-muted/40 px-6 py-3.5 pl-8 text-sm md:px-8 md:pl-10">
          <span className="text-muted-foreground">Als Nächstes · {day(m.next.date, 'EEEE')}</span>
          <span className="flex items-center gap-2 font-medium">
            <span className="h-2 w-2 rounded-full" style={{ background: nk.color }} />
            {m.next.title}{m.next.km ? <span className="tabular-nums text-muted-foreground">{km1(m.next.km)} km</span> : null}
          </span>
        </div>
      )}
    </section>
  )
}

function Race({ m }: { m: M }) {
  const pred = m.prediction.timeS
  const goal = m.race.goalS
  const diff = pred ? pred - goal : null
  const lo = goal - 240, hi = goal + 360
  const pos = (t: number) => `${Math.min(100, Math.max(0, ((t - lo) / (hi - lo)) * 100))}%`
  const mmss = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.round(Math.abs(s) % 60)).padStart(2, '0')}`
  const worst = m.readiness.lines.reduce<ReadinessTone>((a, l) => (TONE[l.tone].rank < TONE[a].rank ? l.tone : a), 'ok')
  const t = TONE[worst]
  return (
    <section className={cx(CARD, 'flex flex-col justify-between gap-6 p-6 md:p-8')}>
      <div className="space-y-1">
        <Title aside={day(m.race.date, 'd. MMM yyyy')}>{m.race.name}</Title>
        <div className="flex items-baseline gap-2 pt-2">
          <span className="text-6xl font-semibold tabular-nums tracking-[-0.05em]">{m.daysToRace}</span>
          <span className="text-base text-muted-foreground">Tage bis zum Start</span>
        </div>
      </div>
      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-muted-foreground">Prognose</span>
          <span className="text-2xl font-semibold tabular-nums tracking-tight">{pred ? fmtClock(pred, true) : '–'}</span>
        </div>
        <div className="relative h-6" aria-hidden="true">
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-muted" />
          {pred && <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-foreground/25" style={{ left: diff! < 0 ? pos(pred) : pos(goal), right: `calc(100% - ${diff! < 0 ? pos(goal) : pos(pred)})` }} />}
          <div className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 rounded bg-foreground" style={{ left: pos(goal) }} />
          {pred && <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground" style={{ left: pos(pred) }} />}
        </div>
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Ziel {fmtClock(goal, true)}</span>
          {diff != null && <span className="tabular-nums">{mmss(diff)} {diff > 0 ? 'langsamer' : 'schneller'}</span>}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-border pt-4">
        <span className="text-sm text-muted-foreground">Rennbereitschaft</span>
        <Pill color={t.fg} bg={t.bg}>{m.readiness.verdict}</Pill>
      </div>
    </section>
  )
}

// ── week ───────────────────────────────────────────────────────────────────────────────────────────────────────
function Week({ m }: { m: M }) {
  const max = Math.max(1, ...m.week.map((d) => Math.max(d.session?.km ?? 0, d.actualKm)))
  const pct = m.plannedKm > 0 ? Math.min(100, (m.doneKm / m.plannedKm) * 100) : 0
  return (
    <section className={cx(CARD, 'space-y-5 p-6 md:p-8')}>
      <Title aside={<span className="tabular-nums"><span className="font-semibold text-foreground">{km1(m.doneKm)}</span> von {km1(m.plannedKm)} km</span>}>
        Diese Woche{m.focus ? <span className="font-normal text-muted-foreground"> · {m.focus}</span> : null}
      </Title>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} /></div>
      <div className="-mx-6 overflow-x-auto px-6 md:mx-0 md:px-0">
        <ol className="grid min-w-[620px] grid-cols-7 gap-2">
          {m.week.map((d) => <DayCol key={d.date} d={d} max={max} />)}
        </ol>
      </div>
    </section>
  )
}

function DayCol({ d, max }: { d: DayRow; max: number }) {
  const s = d.session
  const rest = !s || s.type === 'rest'
  const k = kind(s)
  const planned = s?.km ?? 0
  const done = d.actualKm > 0
  const missed = d.isPast && !done && !rest && !s?.paused
  const h = (v: number) => `${Math.max(8, (v / max) * 100)}%`
  return (
    <li className={cx('flex flex-col gap-3 rounded-xl p-3', d.isToday ? 'bg-card ring-2' : 'bg-muted/40')} style={d.isToday ? { ['--tw-ring-color' as string]: NOW } : undefined}>
      <div className="flex items-baseline gap-1.5 text-xs">
        <span className="font-semibold" style={d.isToday ? { color: NOW } : undefined}>{d.isToday ? 'Heute' : day(d.date, 'EEEEEE')}</span>
        <span className="tabular-nums text-muted-foreground">{day(d.date, 'd.M.')}</span>
      </div>
      <div className="relative h-28">
        {rest ? (
          <div className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-border" />
        ) : (
          <>
            <div className="absolute inset-x-0 bottom-0 rounded-lg border-[1.5px]" style={{ height: h(planned), borderColor: k.color, background: k.soft }} />
            {done && <div className="absolute inset-x-0 bottom-0 rounded-lg" style={{ height: h(d.actualKm), background: k.color }} />}
          </>
        )}
      </div>
      <div className="space-y-0.5">
        <div className={cx('truncate text-sm font-medium', rest && 'text-muted-foreground')}>{rest ? 'Ruhetag' : s!.title}</div>
        <div className="text-xs tabular-nums text-muted-foreground">
          {rest ? ' ' : done ? <>{km1(d.actualKm)} km <span style={{ color: 'var(--color-success)' }}>✓</span></> : missed ? <span style={{ color: 'var(--color-text-red)' }}>ausgelassen</span> : `${km1(planned)} km geplant`}
        </div>
      </div>
    </li>
  )
}

// ── form + notes ───────────────────────────────────────────────────────────────────────────────────────────────
function Form({ m }: { m: M }) {
  const data = m.fitness.slice(-84).map((f) => ({ date: f.date, ctl: Math.round(f.ctl) }))
  const first = data[0]?.ctl ?? 0, last = data[data.length - 1]?.ctl ?? 0
  const stats: [string, string, string][] = [
    ['Fitness', String(last), `${last - first >= 0 ? '+' : ''}${last - first} in 12 Wochen`],
    ['Form', m.tsb == null ? '–' : `${m.tsb > 0 ? '+' : ''}${Math.round(m.tsb)}`, 'Fitness minus Ermüdung'],
    ['Belastung', m.acwr == null ? '–' : m.acwr.toFixed(2).replace('.', ','), 'gut: 0,8 – 1,3'],
  ]
  return (
    <section className={cx(CARD, 'flex flex-col gap-6 p-6 md:p-8')}>
      <Title aside="letzte 12 Wochen">Form</Title>
      <div className="grid grid-cols-3 gap-4">
        {stats.map(([l, v, sub]) => (
          <div key={l}>
            <div className="text-sm text-muted-foreground">{l}</div>
            <div className="text-3xl font-semibold tabular-nums tracking-[-0.03em]">{v}</div>
            <div className="text-xs text-muted-foreground">{sub}</div>
          </div>
        ))}
      </div>
      <div className="min-h-[180px] flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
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
            <Area type="monotone" dataKey="ctl" stroke="var(--color-icon-blue)" strokeWidth={2} fill="url(#ctlFill)" isAnimationActive={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--color-background-card)' }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function Notes({ m }: { m: M }) {
  const [all, setAll] = useState(false)
  const lines = [...m.readiness.lines].sort((a, b) => TONE[a.tone].rank - TONE[b.tone].rank)
  const open = lines.filter((l) => l.tone !== 'ok').length
  const shown = all ? lines : lines.slice(0, 3)
  return (
    <section className={cx(CARD, 'flex flex-col gap-4 p-6 md:p-8')}>
      <Title aside={open ? `${open} offen` : 'alles im Plan'}>Hinweise</Title>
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
      {lines.length > 3 && (
        <button onClick={() => setAll(!all)} className="self-start rounded-full border border-border px-3 py-1.5 text-sm font-medium transition hover:bg-muted">
          {all ? 'Weniger anzeigen' : `Alle ${lines.length} anzeigen`}
        </button>
      )}
      {m.changes.length > 0 && (
        <div className="rounded-xl bg-muted/60 p-4 text-sm">
          <div className="mb-1 text-xs text-muted-foreground">Zuletzt angepasst · {day(m.changes[0].at.slice(0, 10), 'd. MMMM')}</div>
          <p className="leading-snug">{m.changes[0].reason}</p>
        </div>
      )}
    </section>
  )
}

export function PlanNeu({ m }: { m: M }) {
  return (
    <div className="mx-auto w-full min-w-0 max-w-[1180px] space-y-6 py-2 md:space-y-8 md:py-4">
      <div className="space-y-6"><Header m={m} /><BlockTimeline m={m} /></div>
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]"><Today m={m} /><Race m={m} /></div>
      <Week m={m} />
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]"><Form m={m} /><Notes m={m} /></div>
    </div>
  )
}

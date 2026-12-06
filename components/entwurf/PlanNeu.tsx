'use client'

// Plan page, design pass "Neu" (18-01, temporary preview). One dark "today" hero, the race countdown beside it, the
// block as a phase timeline, the week as a day strip and form + notes below. Few surfaces, big type, tabular numbers.
import { Geist } from 'next/font/google'
import { format, parseISO, differenceInCalendarDays } from 'date-fns'
import { de } from 'date-fns/locale'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmtClock, fmtKm } from '@/lib/plan/format'
import { TYPE_LABEL } from '@/components/plan/ui'
import type { PlanSession } from '@/lib/plan/types'
import type { ReadinessTone } from '@/lib/insights/readiness'
import { usePlanModel, type DayRow } from './usePlanModel'

const geist = Geist({ subsets: ['latin'], display: 'swap' })
type M = ReturnType<typeof usePlanModel>

const day = (d: string, f: string) => format(parseISO(d), f, { locale: de })
const km1 = (n: number) => fmtKm(Math.round(n * 10) / 10)
const CARD = 'rounded-[28px] border border-border/70 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04),0_12px_32px_-16px_rgba(0,0,0,0.18)]'
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// Identity of a session kind: easy = teal, quality = brand red, long run = ink. Text stays in text colours.
function kind(s?: PlanSession) {
  if (!s || s.type === 'rest') return { bar: 'bg-border', dot: 'bg-border', label: 'Ruhetag' }
  if (s.type === 'long') return { bar: 'bg-foreground', dot: 'bg-foreground', label: TYPE_LABEL.long }
  if (s.type === 'tempo' || s.type === 'intervals' || s.type === 'race' || s.key) return { bar: 'bg-brand', dot: 'bg-brand', label: TYPE_LABEL[s.type] }
  return { bar: 'bg-teal', dot: 'bg-teal', label: TYPE_LABEL[s.type] }
}

const TONE: Record<ReadinessTone, { color: string; bg: string; fg: string; label: string }> = {
  ok: { color: 'var(--color-success)', bg: 'var(--color-background-green)', fg: 'var(--color-text-green)', label: 'gut' },
  warn: { color: 'var(--color-warning)', bg: 'var(--color-background-yellow)', fg: 'var(--color-text-yellow)', label: 'beobachten' },
  bad: { color: 'var(--color-error)', bg: 'var(--color-background-red)', fg: 'var(--color-text-red)', label: 'kritisch' },
  open: { color: 'var(--color-border-emphasized)', bg: 'var(--color-background-gray)', fg: 'var(--color-text-secondary)', label: 'offen' },
}

function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx('text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground', className)}>{children}</div>
}

// ── header + block timeline ────────────────────────────────────────────────────────────────────────────────────
function Header({ m }: { m: M }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-6">
      <div className="space-y-2">
        <Eyebrow>{day(m.today, 'EEEE, d. MMMM')}</Eyebrow>
        <h1 className="text-4xl font-semibold tracking-[-0.03em] md:text-5xl">
          Woche {m.weekNo}<span className="text-muted-foreground"> / {m.weeks}</span>
        </h1>
      </div>
      <div className="flex gap-2">
        <a className="rounded-full border border-border px-4 py-2 text-sm font-medium transition hover:bg-card" href="#">Krank / Pause</a>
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
    if (last && last.name === name) { last.weeks++; if (state === 'now') last.state = 'now'; else if (state === 'next' && last.state === 'done') last.state = 'now' }
    else phases.push({ name, weeks: 1, state })
  }
  const total = m.blockWeeks.length * 7
  const todayPct = Math.min(100, Math.max(0, (differenceInCalendarDays(parseISO(m.today), parseISO(m.blockStart)) / total) * 100))
  return (
    <div className="space-y-3">
      <div className="relative flex gap-1">
        {phases.map((p, i) => (
          <div key={i} style={{ flexGrow: p.weeks }} className="min-w-0 basis-0 space-y-2">
            <div className={cx('h-1.5 rounded-full', p.state === 'done' ? 'bg-foreground' : p.state === 'now' ? 'bg-brand' : 'bg-border')} />
            <div className={cx('truncate text-xs', p.state === 'now' ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{p.name}</div>
          </div>
        ))}
        <div className="pointer-events-none absolute -top-1 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-[3px] border-background bg-brand shadow" style={{ left: `${todayPct}%` }} aria-label="heute" />
      </div>
    </div>
  )
}

// ── hero: today + race ─────────────────────────────────────────────────────────────────────────────────────────
function Today({ m }: { m: M }) {
  const s = m.insight.session
  const rest = !s || s.type === 'rest'
  const k = kind(s)
  const hr = m.insight.targets.find((t) => /HF/.test(t))
  const pace = s?.pace ?? m.insight.targets.find((t) => /\/km/.test(t))?.match(/\d+:\d{2}/)?.[0]
  return (
    <section className="relative overflow-hidden rounded-[28px] bg-foreground p-7 text-background md:p-10">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand opacity-25 blur-3xl" />
      <div className="relative space-y-8">
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] opacity-60">Heute</span>
          {!rest && <span className="flex items-center gap-1.5 rounded-full bg-background/10 px-2.5 py-1 text-xs font-medium"><span className={cx('h-1.5 w-1.5 rounded-full', k.dot === 'bg-foreground' ? 'bg-background' : k.dot)} />{k.label}</span>}
        </div>
        <h2 className="text-background text-4xl font-semibold leading-none tracking-[-0.035em] md:text-6xl">{rest ? 'Ruhetag' : s!.title}</h2>
        {!rest && (
          <dl className="flex flex-wrap gap-x-10 gap-y-4">
            {s!.km != null && <Metric big value={km1(s!.km)} unit="km" label="Distanz" />}
            {pace && <Metric value={pace} unit="/km" label="Pace" />}
            {hr && <Metric value={hr.replace(/^HF\s*/, '')} unit="bpm" label="Herzfrequenz" />}
          </dl>
        )}
        <p className="max-w-xl text-lg leading-relaxed text-background/80">{m.insight.advice}</p>
        {rest && m.next && (
          <div className="flex items-center justify-between rounded-2xl bg-background/10 px-5 py-4 text-sm">
            <span className="opacity-70">Als Nächstes · {day(m.next.date, 'EEEE')}</span>
            <span className="font-medium">{m.next.title}{m.next.km ? ` · ${km1(m.next.km)} km` : ''}</span>
          </div>
        )}
      </div>
    </section>
  )
}

function Metric({ value, unit, label, big }: { value: string; unit: string; label: string; big?: boolean }) {
  return (
    <div className="space-y-1">
      <dd className="flex items-baseline gap-1 tabular-nums">
        <span className={cx('font-semibold tracking-[-0.03em]', big ? 'text-5xl md:text-6xl' : 'text-3xl md:text-4xl')}>{value}</span>
        <span className="text-sm opacity-60">{unit}</span>
      </dd>
      <dt className="text-xs opacity-60">{label}</dt>
    </div>
  )
}

function Race({ m }: { m: M }) {
  const pred = m.prediction.timeS
  const goal = m.race.goalS
  const diff = pred ? pred - goal : null
  // A scale from goal − 4 min to goal + 6 min, with the goal and the prediction marked on it.
  const lo = goal - 240, hi = goal + 360
  const pos = (t: number) => `${Math.min(100, Math.max(0, ((t - lo) / (hi - lo)) * 100))}%`
  const mmss = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.round(Math.abs(s) % 60)).padStart(2, '0')}`
  const tone = TONE[m.readiness.lines.some((l) => l.tone === 'bad') ? 'bad' : m.readiness.lines.some((l) => l.tone === 'warn') ? 'warn' : 'ok']
  return (
    <section className={cx(CARD, 'flex flex-col justify-between gap-8 p-7 md:p-8')}>
      <div className="space-y-1">
        <Eyebrow>{m.race.name}</Eyebrow>
        <div className="flex items-baseline gap-2">
          <span className="text-7xl font-semibold tabular-nums tracking-[-0.05em] text-brand">{m.daysToRace}</span>
          <span className="text-lg text-muted-foreground">Tage</span>
        </div>
        <div className="text-sm text-muted-foreground">{day(m.race.date, 'EEEE, d. MMMM yyyy')}</div>
      </div>
      <div className="space-y-4">
        <div className="flex items-baseline justify-between text-sm">
          <span className="text-muted-foreground">Prognose</span>
          <span className="text-2xl font-semibold tabular-nums tracking-tight">{pred ? fmtClock(pred, true) : '–'}</span>
        </div>
        <div className="relative h-8">
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-muted" />
          {pred && <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-brand/40" style={{ left: diff! < 0 ? pos(pred) : pos(goal), right: `calc(100% - ${diff! < 0 ? pos(goal) : pos(pred)})` }} />}
          <div className="absolute top-1/2 h-5 w-0.5 -translate-y-1/2 rounded bg-foreground" style={{ left: pos(goal) }} />
          {pred && <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card bg-brand" style={{ left: pos(pred) }} />}
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Ziel {fmtClock(goal, true)}</span>
          {diff != null && <span className="tabular-nums">{diff > 0 ? `${mmss(diff)} langsamer` : `${mmss(diff)} schneller`}</span>}
        </div>
        <div className="flex items-center gap-2 border-t border-border pt-4 text-sm">
          <span className="h-2 w-2 rounded-full" style={{ background: tone.color }} />
          <span className="font-medium">{m.readiness.verdict}</span>
          <span className="text-muted-foreground">· Rennbereitschaft</span>
        </div>
      </div>
    </section>
  )
}

// ── week strip ─────────────────────────────────────────────────────────────────────────────────────────────────
function Week({ m }: { m: M }) {
  const max = Math.max(1, ...m.week.map((d) => Math.max(d.session?.km ?? 0, d.actualKm)))
  const pct = m.plannedKm > 0 ? Math.min(100, (m.doneKm / m.plannedKm) * 100) : 0
  return (
    <section className={cx(CARD, 'space-y-5 p-6 md:p-8')}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <Eyebrow>Diese Woche{m.focus ? ` · ${m.focus}` : ''}</Eyebrow>
          <div className="flex items-baseline gap-1.5 tabular-nums">
            <span className="text-3xl font-semibold tracking-[-0.03em]">{km1(m.doneKm)}</span>
            <span className="text-muted-foreground">/ {km1(m.plannedKm)} km</span>
          </div>
        </div>
        <div className="flex gap-4 text-xs text-muted-foreground">
          {[['bg-teal', 'Locker'], ['bg-brand', 'Qualität'], ['bg-foreground', 'Longrun']].map(([c, l]) => (
            <span key={l} className="flex items-center gap-1.5"><span className={cx('h-2 w-2 rounded-full', c)} />{l}</span>
          ))}
        </div>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-foreground transition-all" style={{ width: `${pct}%` }} /></div>
      <div className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0">
        <ol className="grid min-w-[640px] grid-cols-7 gap-2">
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
  const h = (v: number) => `${Math.max(6, (v / max) * 100)}%`
  return (
    <li className={cx('group flex flex-col gap-3 rounded-2xl p-3 transition', d.isToday ? 'bg-brand-soft ring-1 ring-brand/30' : 'hover:bg-muted')}>
      <div className="flex items-baseline justify-between">
        <span className={cx('text-xs font-medium uppercase tracking-wider', d.isToday ? 'text-brand' : 'text-muted-foreground')}>{day(d.date, 'EEEEEE')}</span>
        <span className="text-xs tabular-nums text-muted-foreground">{day(d.date, 'd.')}</span>
      </div>
      <div className="relative mx-auto h-28 w-full max-w-[44px]">
        {rest ? (
          <div className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-border" />
        ) : (
          <>
            <div className={cx('absolute inset-x-0 bottom-0 rounded-md border border-dashed', d.isToday ? 'border-brand/50' : 'border-border')} style={{ height: h(planned) }} />
            {done && <div className={cx('absolute inset-x-0 bottom-0 rounded-md', k.bar)} style={{ height: h(d.actualKm) }} />}
          </>
        )}
      </div>
      <div className="min-h-[2.5rem] space-y-0.5">
        <div className={cx('truncate text-sm', d.isToday ? 'font-semibold' : 'font-medium', rest && 'text-muted-foreground')}>{rest ? 'Ruhetag' : s!.title}</div>
        <div className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
          {!rest && <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', k.dot)} />}
          {rest ? '—' : done ? `${km1(d.actualKm)} km ✓` : missed ? <span className="text-brand">ausgelassen</span> : `${km1(planned)} km`}
        </div>
      </div>
    </li>
  )
}

// ── form + notes ───────────────────────────────────────────────────────────────────────────────────────────────
function Form({ m }: { m: M }) {
  const box = cx(CARD, 'space-y-6 p-6 md:p-8')
  const data = m.fitness.slice(-84).map((f) => ({ date: f.date, ctl: Math.round(f.ctl) }))
  const first = data[0]?.ctl ?? 0, last = data[data.length - 1]?.ctl ?? 0
  const stats: [string, string, string][] = [
    ['Fitness', String(last), `${last - first >= 0 ? '+' : ''}${last - first} in 12 Wochen`],
    ['Form', m.tsb == null ? '–' : `${m.tsb > 0 ? '+' : ''}${Math.round(m.tsb)}`, 'Fitness minus Ermüdung'],
    ['Belastung', m.acwr == null ? '–' : m.acwr.toFixed(2).replace('.', ','), 'Ziel 0,8 – 1,3'],
  ]
  return (
    <section className={box}>
      <Eyebrow>Form</Eyebrow>
      <div className="grid grid-cols-3 gap-6">
        {stats.map(([l, v, s]) => (
          <div key={l} className="space-y-1">
            <div className="text-sm text-muted-foreground">{l}</div>
            <div className="text-3xl font-semibold tabular-nums tracking-[-0.03em]">{v}</div>
            <div className="text-xs text-muted-foreground">{s}</div>
          </div>
        ))}
      </div>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="ctlFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--color-icon-red)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--color-icon-red)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="date" tickFormatter={(d) => day(d, 'd. MMM')} tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} tickLine={false} axisLine={false} minTickGap={60} />
            <YAxis hide domain={['dataMin - 5', 'dataMax + 5']} />
            <Tooltip cursor={{ stroke: 'var(--color-border-emphasized)' }} content={({ active, payload }) => active && payload?.[0] ? (
              <div className="rounded-xl border border-border bg-popover px-3 py-2 text-xs shadow-lg">
                <div className="text-muted-foreground">{day(payload[0].payload.date, 'EEE d. MMMM')}</div>
                <div className="font-semibold tabular-nums">Fitness {payload[0].value}</div>
              </div>
            ) : null} />
            <Area type="monotone" dataKey="ctl" stroke="var(--color-icon-red)" strokeWidth={2} fill="url(#ctlFill)" isAnimationActive={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--color-background-card)' }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function Notes({ m }: { m: M }) {
  const lines = [...m.readiness.lines].sort((a, b) => ['bad', 'warn', 'open', 'ok'].indexOf(a.tone) - ['bad', 'warn', 'open', 'ok'].indexOf(b.tone))
  return (
    <section className={cx(CARD, 'space-y-6 p-6 md:p-8')}>
      <Eyebrow>Hinweise</Eyebrow>
      <ul className="divide-y divide-border">
        {lines.map((l) => (
          <li key={l.label} className="flex gap-3 py-3 first:pt-0">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: TONE[l.tone].color }} />
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium">{l.label}</span>
                <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ background: TONE[l.tone].bg, color: TONE[l.tone].fg }}>{TONE[l.tone].label}</span>
              </div>
              <p className="text-sm leading-snug text-muted-foreground">{l.text}</p>
            </div>
          </li>
        ))}
      </ul>
      {m.changes.length > 0 && (
        <div className="space-y-2 rounded-2xl bg-muted/60 p-4">
          <div className="text-xs font-medium text-muted-foreground">Zuletzt angepasst · {day(m.changes[0].at.slice(0, 10), 'd. MMMM')}</div>
          <p className="text-sm leading-snug">{m.changes[0].reason}</p>
        </div>
      )}
    </section>
  )
}

export function PlanNeu({ m }: { m: M }) {
  return (
    <div className={cx(geist.className, 'min-h-full bg-background text-foreground antialiased')}>
      <div className="mx-auto max-w-[1180px] space-y-10 px-5 py-8 md:space-y-14 md:px-10 md:py-12">
        <div className="space-y-8"><Header m={m} /><BlockTimeline m={m} /></div>
        <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]"><Today m={m} /><Race m={m} /></div>
        <Week m={m} />
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]"><Form m={m} /><Notes m={m} /></div>
      </div>
    </div>
  )
}

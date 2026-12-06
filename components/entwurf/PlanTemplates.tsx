'use client'

// The Plan page rebuilt on three Astryx page templates (18-01, temporary preview): Executive Summary
// (dashboard-scorecard), Project Status (dashboard-progress) and Service Monitoring (dashboard-alert-rail), with the
// demo athlete's real data (usePlanModel). Read-only; the chosen one becomes the Plan page, the others go.
import { format, parseISO, differenceInCalendarDays } from 'date-fns'
import { de } from 'date-fns/locale'
import { VStack, HStack, StackItem, Layout, LayoutContent, LayoutHeader, LayoutPanel } from '@astryxdesign/core/Layout'
import { Grid } from '@astryxdesign/core/Grid'
import { Text, Heading } from '@astryxdesign/core/Text'
import { Card } from '@astryxdesign/core/Card'
import { Button } from '@astryxdesign/core/Button'
import { Icon } from '@astryxdesign/core/Icon'
import { Divider } from '@astryxdesign/core/Divider'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import { Token } from '@astryxdesign/core/Token'
import { List, ListItem } from '@astryxdesign/core/List'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { useMediaQuery } from '@astryxdesign/core/hooks'
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import { fmtClock, fmtKm } from '@/lib/plan/format'
import { TYPE_LABEL } from '@/components/plan/ui'
import type { ReadinessTone, ReadinessVerdict } from '@/lib/insights/readiness'
import { usePlanModel, type DayRow } from './usePlanModel'
import { PlanNeu } from './PlanNeu'

type M = ReturnType<typeof usePlanModel>

// ── shared bits ───────────────────────────────────────────────────────────────────────────────────────────────────
const C = {
  accent: 'var(--color-accent)', red: 'var(--color-icon-red)', teal: 'var(--color-icon-teal)',
  muted: 'var(--color-border-emphasized)', grid: 'var(--color-border)', text: 'var(--color-text-secondary)',
  ok: 'var(--color-success)', warn: 'var(--color-warning)', bad: 'var(--color-error)',
}
const TICK = { fontSize: 11, fill: C.text }
const day = (d: string, f = 'EEE d.M.') => format(parseISO(d), f, { locale: de })
const km = (n: number) => `${fmtKm(Math.round(n * 10) / 10)} km`
const VERDICT_COLOR: Record<ReadinessVerdict, 'green' | 'yellow' | 'red' | 'gray'> = {
  'Auf Kurs': 'green', 'Mit Fragezeichen': 'yellow', Kritisch: 'red', 'Noch offen': 'gray',
}
const TONE_DOT: Record<ReadinessTone, 'success' | 'warning' | 'error' | 'neutral'> = { ok: 'success', warn: 'warning', bad: 'error', open: 'neutral' }
const TONE_ICON: Record<ReadinessTone, 'success' | 'warning' | 'info'> = { ok: 'success', warn: 'warning', bad: 'warning', open: 'info' }
const TONE_COLOR: Record<ReadinessTone, 'success' | 'warning' | 'accent'> = { ok: 'success', warn: 'warning', bad: 'warning', open: 'accent' }

function dayStatus(d: DayRow) {
  const s = d.session
  if (!s || s.type === 'rest') return { variant: 'neutral' as const, label: 'Ruhetag' }
  if (s.paused) return { variant: 'neutral' as const, label: 'Pause' }
  if (d.actualKm > 0) return { variant: 'success' as const, label: `${km(d.actualKm)} gelaufen` }
  if (d.isPast) return { variant: 'error' as const, label: 'ausgelassen' }
  return { variant: d.isToday ? 'accent' as const : 'neutral' as const, label: d.isToday ? 'heute' : 'geplant' }
}

function SectionHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <HStack hAlign="between" vAlign="center" gap={3}>
      <Heading level={2}>{title}</Heading>
      {hint && <Text type="supporting" color="secondary">{hint}</Text>}
    </HStack>
  )
}

function PageHeader({ m, title }: { m: M; title: string }) {
  return (
    <LayoutHeader padding={6} hasDivider>
      <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
        <VStack gap={1}>
          <Heading level={1}>{title}</Heading>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text color="secondary">{m.race.name} · {day(m.race.date, 'd. MMMM yyyy')} · noch {m.daysToRace} Tage</Text>
            <Token label={m.readiness.verdict} color={VERDICT_COLOR[m.readiness.verdict]} size="sm" />
          </HStack>
        </VStack>
        <HStack gap={3}>
          <Button label="Krank / Pause" />
          <Button label="Plan anpassen" variant="primary" href="/demo/plan/anpassen" />
        </HStack>
      </HStack>
    </LayoutHeader>
  )
}

// Today's session: the answer the page exists for.
function TodayBlock({ m }: { m: M }) {
  const s = m.insight.session
  const rest = !s || s.type === 'rest'
  return (
    <Card padding={6}>
      <VStack gap={4}>
        <VStack gap={1}>
          <Text type="label" color="secondary">Heute · {day(m.today, 'EEEE, d. MMMM')}</Text>
          <HStack gap={3} vAlign="center" wrap="wrap">
            <Heading level={2}>{rest ? 'Ruhetag' : s!.title}</Heading>
            {!rest && <Token label={TYPE_LABEL[s!.type]} color={s!.key ? 'red' : 'default'} size="sm" />}
          </HStack>
          {!rest && <Text color="secondary">{[s!.km ? km(s!.km) : null, s!.pace ? `${s!.pace}/km` : null, ...m.insight.targets].filter(Boolean).join(' · ')}</Text>}
        </VStack>
        <Text type="large" as="p" display="block">{m.insight.advice}</Text>
        {m.insight.why.length > 0 && <Text color="secondary" as="p" display="block">{m.insight.why.join(' ')}</Text>}
        {rest && m.next && (
          <>
            <Divider />
            <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
              <VStack gap={0.5}>
                <Text type="label" color="secondary">Als Nächstes · {day(m.next.date, 'EEEE')}</Text>
                <Text weight="semibold">{m.next.title}</Text>
              </VStack>
              <Text color="secondary" hasTabularNumbers>{[m.next.km ? km(m.next.km) : null, m.next.pace ? `${m.next.pace}/km` : null].filter(Boolean).join(' · ')}</Text>
            </HStack>
          </>
        )}
      </VStack>
    </Card>
  )
}

function WeekList({ m }: { m: M }) {
  return (
    <List hasDividers density="compact" edge="flush">
      {m.week.map((d) => {
        const st = dayStatus(d)
        return (
          <ListItem key={d.date} isSelected={d.isToday}
            startContent={<StatusDot variant={st.variant} label={st.label} />}
            label={<Text weight={d.isToday ? 'semibold' : 'normal'}>{day(d.date, 'EEE')} · {d.session && d.session.type !== 'rest' ? d.session.title : 'Ruhetag'}</Text>}
            endContent={<Text type="supporting" color="secondary" hasTabularNumbers>{d.session?.km ? km(d.session.km) : '–'}</Text>} />
        )
      })}
    </List>
  )
}

function Kpi({ label, value, sub, children }: { label: string; value: string; sub?: string; children?: React.ReactNode }) {
  return (
    <Card padding={5}>
      <VStack gap={1}>
        <Text type="label" color="secondary">{label}</Text>
        <Heading level={2} accessibilityLevel={3}>{value}</Heading>
        {sub && <Text type="supporting" color="secondary">{sub}</Text>}
        {children}
      </VStack>
    </Card>
  )
}

function Spark({ data, color = C.accent }: { data: number[]; color?: string }) {
  return (
    <ResponsiveContainer width="100%" height={40}>
      <LineChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 4, bottom: 4, left: 0, right: 0 }}>
        <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}

function VolumeChart({ m, height = 220 }: { m: M; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={m.blockWeeks} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barGap={-14}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="no" tick={TICK} tickLine={false} axisLine={false} tickFormatter={(n) => `W${n}`} />
        <YAxis tick={TICK} tickLine={false} axisLine={false} />
        <Tooltip formatter={(v: number, k) => [km(v), k === 'planned' ? 'Plan' : 'Gelaufen']} labelFormatter={(n) => `Woche ${n}`} />
        <Bar dataKey="planned" fill={C.grid} barSize={14} radius={[3, 3, 0, 0]} isAnimationActive={false} />
        <Bar dataKey="done" barSize={14} radius={[3, 3, 0, 0]} isAnimationActive={false}>
          {m.blockWeeks.map((w) => <Cell key={w.no} fill={w.current ? C.red : C.accent} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function FitnessChart({ m, height = 220 }: { m: M; height?: number }) {
  const data = m.fitness.slice(-84).map((f) => ({ ...f, label: day(f.date, 'd.M.') }))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="label" tick={TICK} tickLine={false} axisLine={false} minTickGap={40} />
        <YAxis tick={TICK} tickLine={false} axisLine={false} />
        <Tooltip formatter={(v: number, k) => [Math.round(v), k === 'ctl' ? 'Fitness' : k === 'atl' ? 'Ermüdung' : 'Form']} />
        <Line dataKey="ctl" stroke={C.accent} strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line dataKey="atl" stroke={C.red} strokeWidth={1.5} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <HStack gap={4} wrap="wrap">
      {items.map(([color, label]) => (
        <HStack key={label} gap={1.5} vAlign="center">
          <svg width="10" height="10" aria-hidden="true"><rect width="10" height="10" rx="2" fill={color} /></svg>
          <Text type="supporting" color="secondary">{label}</Text>
        </HStack>
      ))}
    </HStack>
  )
}

function ChartCard({ title, hint, children, legend }: { title: string; hint?: string; children: React.ReactNode; legend?: [string, string][] }) {
  return (
    <Card padding={5}>
      <VStack gap={3}>
        <VStack gap={0.5}><Heading level={3}>{title}</Heading>{hint && <Text type="supporting" color="secondary">{hint}</Text>}</VStack>
        {children}
        {legend && <Legend items={legend} />}
      </VStack>
    </Card>
  )
}

// What changed and why: the engine's changes, then the readiness lines that need attention.
function WhyRail({ m }: { m: M }) {
  const notes = m.readiness.lines.filter((l) => l.tone !== 'ok')
  return (
    <VStack gap={2}>
      {m.changes.slice(0, 3).map((c) => (
        <Card key={c.id} padding={5}>
          <HStack gap={3} vAlign="start">
            <Icon icon="info" color="accent" size="md" label="Plan-Änderung" />
            <StackItem size="fill"><VStack gap={1}>
              <Heading level={4} accessibilityLevel={3}>Plan angepasst · {day(c.at.slice(0, 10), 'd.M.')}</Heading>
              <Text color="secondary">{c.reason}</Text>
            </VStack></StackItem>
          </HStack>
        </Card>
      ))}
      {notes.map((l) => (
        <Card key={l.label} padding={5}>
          <HStack gap={3} vAlign="start">
            <Icon icon={TONE_ICON[l.tone]} color={TONE_COLOR[l.tone]} size="md" label={l.label} />
            <StackItem size="fill"><VStack gap={1}>
              <Heading level={4} accessibilityLevel={3}>{l.label}</Heading>
              <Text color="secondary">{l.text}</Text>
            </VStack></StackItem>
          </HStack>
        </Card>
      ))}
    </VStack>
  )
}

function Goal({ title, value, max, left, right }: { title: string; value: number; max: number; left: string; right: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0
  const variant = pct >= 90 ? 'success' : pct >= 75 ? 'warning' : 'error'
  return (
    <VStack gap={2}>
      <HStack hAlign="between" vAlign="center" gap={3}>
        <StackItem size="fill"><Heading level={4} accessibilityLevel={3}>{title}</Heading></StackItem>
        <Text type="supporting" color="secondary">{pct} %</Text>
      </HStack>
      <ProgressBar value={Math.min(value, max)} max={max} variant={variant} label={title} isLabelHidden />
      <HStack hAlign="between" gap={4}>
        <Text type="supporting" color="secondary">{left}</Text>
        <Text type="supporting" color="secondary">{right}</Text>
      </HStack>
    </VStack>
  )
}

// ── 1 · Executive Summary ─────────────────────────────────────────────────────────────────────────────────────────
function SummaryPage({ m }: { m: M }) {
  const narrow = useMediaQuery('(max-width: 1024px)')
  const pred = m.prediction.timeS
  const rail = (
    <VStack gap={6}><SectionHeading title="Was sich geändert hat" hint="Plan-Engine" /><WhyRail m={m} /></VStack>
  )
  return (
    <Layout height="fill" contentWidth={1440}
      header={<PageHeader m={m} title={`Woche ${m.weekNo} von ${m.weeks}${m.focus ? ` · ${m.focus}` : ''}`} />}
      content={
        <LayoutContent role="main" padding={6}>
          <VStack gap={10}>
            <TodayBlock m={m} />
            <VStack gap={6}>
              <SectionHeading title="Kennzahlen" hint="diese Woche" />
              <Grid columns={{ minWidth: 150, repeat: 'fit' }} gap={2}>
                <Kpi label="Umfang" value={km(m.doneKm)} sub={`von ${km(m.plannedKm)} geplant`} />
                <Kpi label="Prognose" value={pred ? fmtClock(pred, true) : '–'} sub={`Ziel ${fmtClock(m.race.goalS, true)}`} />
                <Kpi label="Form (TSB)" value={m.tsb == null ? '–' : `${m.tsb > 0 ? '+' : ''}${Math.round(m.tsb)}`} sub="Fitness minus Ermüdung" />
                <Kpi label="Belastung" value={m.acwr == null ? '–' : m.acwr.toFixed(2).replace('.', ',')} sub="akut zu chronisch" />
              </Grid>
            </VStack>
            <VStack gap={6}>
              <SectionHeading title="Zielerreichung" hint={`Block seit ${day(m.blockStart, 'd.M.')}`} />
              <Goal title="Wochenumfang" value={m.doneKm} max={m.plannedKm} left="gelaufen" right={`${km(m.doneKm)} / ${km(m.plannedKm)}`} />
              <Divider />
              <Goal title="Blockumfang bis heute" value={m.blockDone} max={m.blockPlannedToDate} left="gelaufen seit Blockstart" right={`${km(m.blockDone)} / ${km(m.blockPlannedToDate)}`} />
              <Divider />
              <Goal title="Längster Lauf" value={m.longest} max={m.race.distanceKm} left="im Block" right={`${km(m.longest)} / ${km(m.race.distanceKm)}`} />
              {pred && <><Divider /><Goal title="Zielzeit" value={m.race.goalS} max={pred} left={`Prognose ${fmtClock(pred, true)}`} right={`Ziel ${fmtClock(m.race.goalS, true)}`} /></>}
            </VStack>
            <VStack gap={6}>
              <SectionHeading title="Verlauf" hint="Block und letzte 12 Wochen" />
              <Grid columns={{ minWidth: 330, repeat: 'fit', max: 2 }} gap={3}>
                <ChartCard title="Wochenumfang" hint="Plan und gelaufen pro Blockwoche" legend={[[C.grid, 'Plan'], [C.accent, 'Gelaufen'], [C.red, 'diese Woche']]}><VolumeChart m={m} /></ChartCard>
                <ChartCard title="Fitness und Ermüdung" hint="CTL und ATL" legend={[[C.accent, 'Fitness'], [C.red, 'Ermüdung']]}><FitnessChart m={m} /></ChartCard>
              </Grid>
            </VStack>
            {narrow && rail}
          </VStack>
        </LayoutContent>
      }
      end={narrow ? undefined : <LayoutPanel width={400} padding={6} hasDivider role="complementary" label="Was sich geändert hat">{rail}</LayoutPanel>}
    />
  )
}

// ── 2 · Project Status ────────────────────────────────────────────────────────────────────────────────────────────
function StatusPage({ m }: { m: M }) {
  // Phases: consecutive block weeks with the same focus, as bars on a day axis with a "Heute" line.
  const phases: { name: string; from: number; len: number; state: 'done' | 'now' | 'next' }[] = []
  for (const w of m.blockWeeks) {
    const from = differenceInCalendarDays(parseISO(w.start), parseISO(m.blockStart))
    const name = w.focus.split(/[:·(]/)[0].trim()
    const last = phases[phases.length - 1]
    const state = w.past ? 'done' : w.current ? 'now' : 'next'
    if (last && last.name === name) { last.len += 7; if (state === 'now' || (state === 'next' && last.state === 'done')) last.state = state === 'now' ? 'now' : last.state }
    else phases.push({ name, from, len: 7, state })
  }
  const todayX = differenceInCalendarDays(parseISO(m.today), parseISO(m.blockStart))
  const total = m.blockWeeks.length * 7
  const PHASE_COLOR = { done: C.ok, now: C.red, next: C.muted }
  let left = m.blockPlanned
  const burn = m.blockWeeks.map((w) => {
    const ideal = m.blockPlanned - m.blockWeeks.filter((x) => x.no <= w.no).reduce((a, x) => a + x.planned, 0)
    left -= w.done
    return { no: w.no, ideal: Math.round(ideal), actual: w.past || w.current ? Math.round(left) : null }
  })
  const pie = [
    { name: 'Gelaufen', value: Math.round(m.blockDone), color: C.ok },
    { name: 'Offen bis heute', value: Math.max(0, Math.round(m.blockPlannedToDate - m.blockDone)), color: C.warn },
    { name: 'Noch geplant', value: Math.max(0, Math.round(m.blockPlanned - m.blockPlannedToDate)), color: C.muted },
  ]
  const risks = m.readiness.lines.filter((l) => l.tone !== 'ok')
  return (
    <Layout height="fill" contentWidth={1440}
      header={<PageHeader m={m} title={`${m.race.shortName}: Woche ${m.weekNo} von ${m.weeks}`} />}
      content={
        <LayoutContent role="main" padding={6}>
          <VStack gap={10}>
            <TodayBlock m={m} />
            <VStack gap={4}>
              <SectionHeading title="Trainingsblock" hint={`Tag 0–${total} · gestrichelt: heute`} />
              <ResponsiveContainer width="100%" height={Math.max(160, phases.length * 40 + 40)}>
                <BarChart data={phases} layout="vertical" margin={{ top: 16, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid horizontal={false} stroke={C.grid} />
                  <XAxis type="number" domain={[0, total]} tick={TICK} tickLine={false} axisLine={false} tickFormatter={(d) => `T${d}`} />
                  <YAxis type="category" dataKey="name" tick={TICK} tickLine={false} axisLine={false} width={110} />
                  <Bar dataKey="from" stackId="a" fill="transparent" isAnimationActive={false} />
                  <Bar dataKey="len" stackId="a" barSize={12} radius={6} isAnimationActive={false}>
                    {phases.map((p) => <Cell key={p.name + p.from} fill={PHASE_COLOR[p.state]} />)}
                  </Bar>
                  <ReferenceLine x={todayX} stroke={C.text} strokeDasharray="4 4" label={{ value: 'Heute', position: 'top', fontSize: 11, fill: C.text }} />
                </BarChart>
              </ResponsiveContainer>
              <Legend items={[[C.ok, 'abgeschlossen'], [C.red, 'läuft'], [C.muted, 'kommt']]} />
            </VStack>
            <Divider />
            <Grid columns={{ minWidth: 300, repeat: 'fit', max: 3 }} gap={8}>
              <VStack gap={3}>
                <VStack gap={0.5}><Heading level={3}>Blockfortschritt</Heading><Text type="supporting" color="secondary">{km(m.blockDone)} von {km(m.blockPlanned)}</Text></VStack>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart><Pie data={pie} dataKey="value" innerRadius={55} outerRadius={80} startAngle={90} endAngle={-270} isAnimationActive={false}>
                    {pie.map((p) => <Cell key={p.name} fill={p.color} />)}</Pie><Tooltip formatter={(v: number) => km(v)} /></PieChart>
                </ResponsiveContainer>
                <Legend items={pie.map((p) => [p.color, p.name])} />
              </VStack>
              <VStack gap={3}>
                <VStack gap={0.5}><Heading level={3}>Umfang offen</Heading><Text type="supporting" color="secondary">verbleibende km im Block</Text></VStack>
                <ResponsiveContainer width="100%" height={180}>
                  <LineChart data={burn} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={C.grid} />
                    <XAxis dataKey="no" tick={TICK} tickLine={false} axisLine={false} tickFormatter={(n) => `W${n}`} />
                    <YAxis tick={TICK} tickLine={false} axisLine={false} />
                    <Tooltip formatter={(v: number, k) => [km(v), k === 'ideal' ? 'nach Plan' : 'tatsächlich']} labelFormatter={(n) => `Woche ${n}`} />
                    <Line dataKey="ideal" stroke={C.muted} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                    <Line dataKey="actual" stroke={C.accent} strokeWidth={2} dot={false} isAnimationActive={false} connectNulls={false} />
                  </LineChart>
                </ResponsiveContainer>
                <Legend items={[[C.accent, 'tatsächlich'], [C.muted, 'nach Plan']]} />
              </VStack>
              <VStack gap={3}>
                <VStack gap={0.5}><Heading level={3}>Risiken</Heading><Text type="supporting" color="secondary">aus der Rennbereitschaft</Text></VStack>
                <List hasDividers density="compact" edge="flush">
                  {risks.map((l) => (
                    <ListItem key={l.label} label={<Text weight="medium">{l.label}</Text>} description={<Text type="supporting" color="secondary">{l.text}</Text>}
                      endContent={<Token label={l.tone === 'bad' ? 'kritisch' : l.tone === 'warn' ? 'beobachten' : 'offen'} color={l.tone === 'bad' ? 'red' : l.tone === 'warn' ? 'yellow' : 'gray'} size="sm" />} />
                  ))}
                  {risks.length === 0 && <ListItem label="Keine offenen Risiken" />}
                </List>
              </VStack>
            </Grid>
            <Divider />
            <VStack gap={4}><SectionHeading title="Diese Woche" hint={`${km(m.doneKm)} von ${km(m.plannedKm)}`} /><WeekList m={m} /></VStack>
          </VStack>
        </LayoutContent>
      }
    />
  )
}

// ── 3 · Service Monitoring ────────────────────────────────────────────────────────────────────────────────────────
function MonitorPage({ m }: { m: M }) {
  const narrow = useMediaQuery('(max-width: 1024px)')
  const last = m.fitness.slice(-42)
  const ctl = last.map((f) => f.ctl)
  const tsb = last.map((f) => f.tsb)
  const acwr = m.acwrRecent.filter((x): x is number => x != null).slice().reverse()
  const weekly = m.blockWeeks.filter((w) => w.past || w.current).map((w) => w.done)
  const rail = (
    <VStack gap={6}>
      <VStack gap={3}>
        <HStack hAlign="between" vAlign="center"><Heading level={3}>Hinweise</Heading><Token label={`${m.readiness.lines.filter((l) => l.tone !== 'ok').length} offen`} size="sm" color="yellow" /></HStack>
        <List hasDividers density="compact" edge="flush">
          {m.readiness.lines.map((l) => (
            <ListItem key={l.label} align="first-line" startContent={<StatusDot variant={TONE_DOT[l.tone]} label={l.tone} />}
              label={<Text weight="medium">{l.label}</Text>} description={<Text type="supporting" color="secondary">{l.text}</Text>} />
          ))}
        </List>
      </VStack>
      <Divider />
      <VStack gap={3}><HStack hAlign="between" vAlign="center"><Heading level={3}>Diese Woche</Heading><Text type="supporting" color="secondary">{km(m.doneKm)} / {km(m.plannedKm)}</Text></HStack><WeekList m={m} /></VStack>
    </VStack>
  )
  return (
    <Layout height="fill" contentWidth={1440}
      header={<PageHeader m={m} title={`Heute, ${day(m.today, 'EEEE d. MMMM')}`} />}
      content={
        <LayoutContent role="main" padding={6}>
          <VStack gap={8}>
            <TodayBlock m={m} />
            <Grid columns={{ minWidth: 150, repeat: 'fit' }} gap={2}>
              <Kpi label="Fitness (CTL)" value={ctl.length ? String(Math.round(ctl[ctl.length - 1])) : '–'} sub="letzte 6 Wochen"><Spark data={ctl} /></Kpi>
              <Kpi label="Form (TSB)" value={m.tsb == null ? '–' : `${m.tsb > 0 ? '+' : ''}${Math.round(m.tsb)}`} sub="Fitness minus Ermüdung"><Spark data={tsb} color={C.teal} /></Kpi>
              <Kpi label="Belastung (ACWR)" value={m.acwr == null ? '–' : m.acwr.toFixed(2).replace('.', ',')} sub="Ziel 0,8–1,3"><Spark data={acwr} color={C.red} /></Kpi>
              <Kpi label="Wochenumfang" value={km(m.doneKm)} sub={`Plan ${km(m.plannedKm)}`}><Spark data={weekly} /></Kpi>
            </Grid>
            <Grid columns={{ minWidth: 360, repeat: 'fit', max: 2 }} gap={3}>
              <ChartCard title="Fitness und Ermüdung" hint="letzte 12 Wochen" legend={[[C.accent, 'Fitness'], [C.red, 'Ermüdung']]}><FitnessChart m={m} height={260} /></ChartCard>
              <ChartCard title="Wochenumfang" hint="Plan und gelaufen" legend={[[C.grid, 'Plan'], [C.accent, 'Gelaufen'], [C.red, 'diese Woche']]}><VolumeChart m={m} height={260} /></ChartCard>
            </Grid>
            {narrow && rail}
          </VStack>
        </LayoutContent>
      }
      end={narrow ? undefined : <LayoutPanel width={400} padding={6} hasDivider role="complementary" label="Hinweise und Woche">{rail}</LayoutPanel>}
    />
  )
}

export const PLAN_TEMPLATES = ['neu', 'summary', 'status', 'monitor'] as const
export type PlanTemplate = (typeof PLAN_TEMPLATES)[number]
const TITLES: Record<PlanTemplate, string> = { neu: 'Neu (Entwurf)', summary: 'Executive Summary', status: 'Project Status', monitor: 'Service Monitoring' }
const PAGES: Record<PlanTemplate, (p: { m: M }) => React.ReactNode> = { neu: PlanNeu, summary: SummaryPage, status: StatusPage, monitor: MonitorPage }

export function PlanTemplatePage({ id }: { id: PlanTemplate }) {
  const m = usePlanModel()
  const Page = PAGES[id]
  return (
    <VStack gap={4} style={{ minWidth: 0 }}>
      <HStack gap={2} wrap="wrap" padding={4}>
        {PLAN_TEMPLATES.map((t) => (
          <Button key={t} label={TITLES[t]} variant={t === id ? 'primary' : 'secondary'} href={`/demo/plan-vorlage/${t}`} />
        ))}
      </HStack>
      <Page m={m} />
    </VStack>
  )
}

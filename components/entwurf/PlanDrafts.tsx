'use client'

// Three layout drafts of the Plan page (18-01, temporary) on Astryx components, without the card stack: each answers
// "what do I run today, and why" first. Same data as the Plan page (usePlanModel). Removed once one is chosen.
import { format, parseISO } from 'date-fns'
import { de } from 'date-fns/locale'
import { VStack } from '@astryxdesign/core/VStack'
import { HStack } from '@astryxdesign/core/HStack'
import { Grid, GridSpan } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { Divider } from '@astryxdesign/core/Divider'
import { List, ListItem } from '@astryxdesign/core/List'
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList'
import { Table, pixel } from '@astryxdesign/core/Table'
import { StatusDot } from '@astryxdesign/core/StatusDot'
import { Link } from '@astryxdesign/core/Link'
import { fmtClock, fmtKm } from '@/lib/plan/format'
import { TYPE_LABEL } from '@/components/plan/ui'
import type { ReadinessTone } from '@/lib/insights/readiness'
import { usePlanModel, type DayRow } from './usePlanModel'

type Model = ReturnType<typeof usePlanModel>

const day = (d: string, f = 'EEE d.M.') => format(parseISO(d), f, { locale: de })
const TONE: Record<ReadinessTone, 'success' | 'warning' | 'error' | 'neutral'> = { ok: 'success', warn: 'warning', bad: 'error', open: 'neutral' }

function status(d: DayRow) {
  const s = d.session
  if (!s || s.type === 'rest') return { variant: 'neutral' as const, label: 'Ruhetag' }
  if (s.paused) return { variant: 'neutral' as const, label: 'Pause' }
  if (d.actualKm > 0) return { variant: 'success' as const, label: `${fmtKm(d.actualKm)} km gelaufen` }
  if (d.isPast) return { variant: 'error' as const, label: 'ausgelassen' }
  return { variant: d.isToday ? 'accent' as const : 'neutral' as const, label: d.isToday ? 'heute' : 'geplant' }
}

function Context({ m }: { m: Model }) {
  return (
    <Text type="supporting" color="secondary">
      {m.race.name} · in {m.daysToRace} Tagen · Woche {m.weekNo} von {m.weeks}{m.focus ? ` · ${m.focus}` : ''}
    </Text>
  )
}

function Today({ m, size = 'large' }: { m: Model; size?: 'large' | 'compact' }) {
  const s = m.insight.session
  return (
    <VStack gap={size === 'large' ? 4 : 3}>
      <VStack gap={1}>
        <Text type="label" color="accent">Heute · {day(m.today, 'EEEE d. MMMM')}</Text>
        <Heading level={1} type={size === 'large' ? 'display-2' : undefined}>{s?.type === 'rest' || !s ? 'Ruhetag' : s.title}</Heading>
        {s && s.type !== 'rest' && (
          <Text color="secondary">{[TYPE_LABEL[s.type], s.km ? `${fmtKm(s.km)} km` : null, s.pace ? `${s.pace}/km` : null].filter(Boolean).join(' · ')}</Text>
        )}
      </VStack>
      <Text type={size === 'large' ? 'large' : 'body'} as="p" display="block">{m.insight.advice}</Text>
      {(!s || s.type === 'rest') && m.next && (
        <Text color="secondary" as="p" display="block">
          Als Nächstes: <Text weight="semibold" color="primary">{day(m.next.date, 'EEEE')} · {m.next.title}</Text>
          {' · '}{[m.next.km ? `${fmtKm(m.next.km)} km` : null, m.next.pace ? `${m.next.pace}/km` : null].filter(Boolean).join(' · ')}
        </Text>
      )}
      {(m.insight.targets.length > 0 || m.insight.why.length > 0) && (
        <MetadataList columns={size === 'large' ? 2 : 'single'}>
          {m.insight.targets.length > 0 && <MetadataListItem label="Ziele">{m.insight.targets.join(' · ')}</MetadataListItem>}
          {m.insight.why.length > 0 && <MetadataListItem label="Warum">{m.insight.why.join(' ')}</MetadataListItem>}
          {m.insight.yesterday && <MetadataListItem label="Gestern">{m.insight.yesterday.replace(/^Gestern:\s*/, '')}</MetadataListItem>}
        </MetadataList>
      )}
    </VStack>
  )
}

function Readiness({ m }: { m: Model }) {
  return (
    <VStack gap={3}>
      <HStack gap={2} align="center"><Heading level={3}>Rennbereitschaft</Heading><Text type="supporting" color="secondary">{m.readiness.verdict}</Text></HStack>
      <List density="compact">
        {m.readiness.lines.map((l) => (
          <ListItem key={l.label} align="first-line" startContent={<StatusDot variant={TONE[l.tone]} label={l.tone} />}
            label={<Text weight="medium">{l.label}</Text>} description={<Text type="supporting" color="secondary">{l.text}</Text>} />
        ))}
      </List>
      {m.prediction.timeS && (
        <Text type="supporting" color="secondary">Prognose {fmtClock(m.prediction.timeS, true)} · Ziel {fmtClock(m.race.goalS, true)}</Text>
      )}
    </VStack>
  )
}

function WeekList({ m }: { m: Model }) {
  return (
    <VStack gap={2}>
      <HStack hAlign="between" align="center"><Heading level={3}>Diese Woche</Heading>
        <Text type="supporting" color="secondary" hasTabularNumbers>{fmtKm(m.doneKm)} von {fmtKm(m.plannedKm)} km</Text></HStack>
      <List hasDividers density="compact">
        {m.week.map((d) => {
          const st = status(d)
          return (
            <ListItem key={d.date} isSelected={d.isToday}
              startContent={<Text type="supporting" color="secondary" hasTabularNumbers>{day(d.date, 'EEE')}</Text>}
              label={d.session && d.session.type !== 'rest' ? d.session.title : 'Ruhetag'}
              endContent={<HStack gap={2} align="center"><Text type="supporting" hasTabularNumbers>{d.session?.km ? `${fmtKm(d.session.km)} km` : '–'}</Text><StatusDot variant={st.variant} label={st.label} tooltip={st.label} /></HStack>} />
          )
        })}
      </List>
    </VStack>
  )
}

// A — "Heute": one large answer, the week and the readiness as quiet columns beside it (executive-summary layout).
function DraftHeute({ m }: { m: Model }) {
  return (
    <VStack gap={8} maxWidth={1100}>
      <Context m={m} />
      <Today m={m} />
      <Divider />
      <Grid columns={{ minWidth: 320 }} columnGap={10} rowGap={8}>
        <WeekList m={m} />
        <Readiness m={m} />
      </Grid>
    </VStack>
  )
}

// B — "Woche": the week as a table is the page; today is its highlighted row, the reasons sit right under it.
function DraftWoche({ m }: { m: Model }) {
  const rows = m.week.map((d) => ({ ...d, id: d.date }))
  return (
    <VStack gap={6} maxWidth={1100}>
      <VStack gap={1}><Context m={m} /><Heading level={1}>Woche {m.weekNo}</Heading></VStack>
      <MetadataList orientation="horizontal" columns={4}>
        <MetadataListItem label="Gelaufen">{fmtKm(m.doneKm)} km</MetadataListItem>
        <MetadataListItem label="Geplant">{fmtKm(m.plannedKm)} km</MetadataListItem>
        <MetadataListItem label="Prognose">{m.prediction.timeS ? fmtClock(m.prediction.timeS, true) : '–'}</MetadataListItem>
        <MetadataListItem label="Bereitschaft">{m.readiness.verdict}</MetadataListItem>
      </MetadataList>
      <Table data={rows} idKey="id" density="balanced" hasHover columns={[
        { key: 'date', header: 'Tag', width: pixel(110), renderCell: (d) => <Text weight={d.isToday ? 'semibold' : 'normal'}>{day(d.date)}</Text> },
        { key: 'session', header: 'Einheit', renderCell: (d) => <VStack gap={0.5}>
            <Text weight={d.isToday ? 'semibold' : 'normal'}>{d.session && d.session.type !== 'rest' ? d.session.title : 'Ruhetag'}</Text>
            {d.isToday && <Text type="supporting" color="secondary">{m.insight.advice}</Text>}</VStack> },
        { key: 'type', header: 'Art', width: pixel(120), renderCell: (d) => <Text color="secondary">{d.session ? TYPE_LABEL[d.session.type] : ''}</Text> },
        { key: 'plan', header: 'Plan', width: pixel(90), align: 'end', renderCell: (d) => <Text hasTabularNumbers>{d.session?.km ? fmtKm(d.session.km) : '–'}</Text> },
        { key: 'ist', header: 'Ist', width: pixel(90), align: 'end', renderCell: (d) => <Text hasTabularNumbers>{d.actualKm ? fmtKm(d.actualKm) : ''}</Text> },
        { key: 'status', header: '', width: pixel(40), renderCell: (d) => { const st = status(d); return <StatusDot variant={st.variant} label={st.label} tooltip={st.label} /> } },
      ]} />
      <Grid columns={{ minWidth: 320 }} columnGap={10} rowGap={8}>
        <VStack gap={2}><Heading level={3}>Warum heute so</Heading>
          {m.insight.why.map((w) => <Text key={w} as="p" display="block" color="secondary">{w}</Text>)}
          {m.insight.yesterday && <Text as="p" display="block" color="secondary">{m.insight.yesterday}</Text>}</VStack>
        <Readiness m={m} />
      </Grid>
    </VStack>
  )
}

// C — "Agenda": one column, day by day like a training diary; today open, the other days one line each (phone-first).
function DraftAgenda({ m }: { m: Model }) {
  return (
    <VStack gap={6} maxWidth={680}>
      <Context m={m} />
      <List hasDividers density="spacious">
        {m.week.map((d) => {
          const st = status(d)
          if (d.isToday) return <ListItem key={d.date} isSelected label={<Today m={m} size="compact" />} />
          return (
            <ListItem key={d.date}
              startContent={<VStack gap={0} width={44}><Text type="supporting" color="secondary">{day(d.date, 'EEE')}</Text><Text weight="semibold" hasTabularNumbers>{day(d.date, 'd.')}</Text></VStack>}
              label={<Text color={d.isPast ? 'secondary' : 'primary'}>{d.session && d.session.type !== 'rest' ? d.session.title : 'Ruhetag'}</Text>}
              description={d.session && d.session.type !== 'rest' ? <Text type="supporting" color="secondary">{[TYPE_LABEL[d.session.type], d.session.km ? `${fmtKm(d.session.km)} km` : null].filter(Boolean).join(' · ')}</Text> : undefined}
              endContent={<HStack gap={2} align="center"><Text type="supporting" color="secondary">{st.label}</Text><StatusDot variant={st.variant} label={st.label} /></HStack>} />
          )
        })}
      </List>
      <Divider />
      <Readiness m={m} />
    </VStack>
  )
}

export const DRAFTS = { heute: DraftHeute, woche: DraftWoche, agenda: DraftAgenda } as const

export function PlanDraft({ variant }: { variant: keyof typeof DRAFTS }) {
  const m = usePlanModel()
  const Draft = DRAFTS[variant]
  return (
    <VStack gap={6}>
      <HStack gap={4}>{(Object.keys(DRAFTS) as (keyof typeof DRAFTS)[]).map((k) => (
        <Link key={k} href={`/demo/entwurf/${k}`}><Text weight={k === variant ? 'semibold' : 'normal'} color={k === variant ? 'primary' : 'secondary'}>Entwurf {k}</Text></Link>
      ))}</HStack>
      <Draft m={m} />
    </VStack>
  )
}

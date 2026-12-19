'use client'

import { Fragment, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAppHref } from '@/components/AppBase'
import { useQuery } from '@tanstack/react-query'
import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { de } from 'date-fns/locale'
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react'
import { RUN_TYPES, type RunType } from '@/lib/analytics/run-metrics'
import type { RunSummary } from '@/lib/analytics/run-view'
import { RunTypeTag, fmtClock, fmtNum, fmtPace, percentile } from '@/components/runs/format'
import { CrossTrainingList } from '@/components/runs/CrossTrainingList'
import { useCrossTraining } from '@/components/plan/CrossTrainingLog'
import { CROSS_SPORTS, CROSS_TYPES, type CrossType } from '@/lib/analytics/cross-training'
import { useToday } from '@/lib/use-today'
import { BTN, CARD, RUN_KIND, chip, cx } from '@/components/ui/surface'

type SortKey = 'date' | 'km' | 'paceS' | 'hr' | 'effMpb'
const COLUMNS: { key: SortKey | null; label: string; align?: 'right' }[] = [
  { key: 'date', label: 'Datum' },
  { key: null, label: 'Typ' },
  { key: 'km', label: 'Distanz', align: 'right' },
  { key: null, label: 'Zeit', align: 'right' },
  { key: 'paceS', label: 'Pace', align: 'right' },
  { key: 'hr', label: 'Ø HF', align: 'right' },
  { key: null, label: 'Kadenz', align: 'right' },
  { key: null, label: 'Höhe', align: 'right' },
  { key: 'effMpb', label: 'Effizienz' },
]
const PAGE = 50

const monday = (d: string) => format(startOfWeek(parseISO(d), { weekStartsOn: 1 }), 'yyyy-MM-dd')
const sumKm = (rs: RunSummary[]) => rs.reduce((t, r) => t + r.km, 0)

function weekLabel(start: string, today: string) {
  const thisWeek = monday(today)
  if (start === thisWeek) return 'Diese Woche'
  if (start === format(addDays(parseISO(thisWeek), -7), 'yyyy-MM-dd')) return 'Letzte Woche'
  const s = parseISO(start)
  return `${format(s, 'd. MMM', { locale: de })} – ${format(addDays(s, 6), 'd. MMM yyyy', { locale: de })}`
}

function Metric({ value, unit, label }: { value: string; unit: string; label: string }) {
  return (
    <div>
      <div className="flex items-baseline gap-1 tabular-nums">
        <span className="text-2xl font-semibold tracking-[-0.03em] md:text-3xl">{value}</span>
        <span className="text-sm text-muted-foreground">{unit}</span>
      </div>
      <div className="mt-0.5 text-xs text-muted-foreground">{label}</div>
    </div>
  )
}

export default function RunsPage() {
  const router = useRouter()
  const href = useAppHref()          // the demo mounts the app under /demo (Phase 5)
  const { data: runs = [], isLoading, isError } = useQuery<RunSummary[]>({
    queryKey: ['runs'],
    queryFn: async () => {
      const r = await fetch('/api/running/runs')
      if (!r.ok) throw new Error()
      return r.json()
    },
  })
  const [type, setType] = useState<RunType | 'Alle'>('Alle')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'date', dir: -1 })
  const [shown, setShown] = useState(PAGE)
  // Cross-training (08-04): a sport row above the run types; Läufe stays the default and unchanged.
  const today = useToday()
  const { data: cross = [] } = useCrossTraining()
  const [sport, setSport] = useState<CrossType | 'Läufe'>('Läufe')
  const sportCounts = useMemo(() => {
    const c: Partial<Record<CrossType, number>> = {}
    for (const r of cross) c[r.type] = (c[r.type] ?? 0) + 1
    return c
  }, [cross])
  const crossRows = useMemo(() => (sport === 'Läufe' ? [] : cross.filter((r) => r.type === sport)), [cross, sport])

  const counts = useMemo(() => {
    const c: Partial<Record<RunType, number>> = {}
    for (const r of runs) c[r.runType] = (c[r.runType] ?? 0) + 1
    return c
  }, [runs])

  const rows = useMemo(() => {
    const list = runs.filter((r) => type === 'Alle' || r.runType === type)
    const v = (r: RunSummary) => (sort.key === 'date' ? r.date + (r.startTime ?? '') : r[sort.key])
    return [...list].sort((a, b) => {
      const x = v(a), y = v(b)
      if (x == null) return 1
      if (y == null) return -1
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir
    })
  }, [runs, type, sort])

  // Sorted by date, the list reads as a training diary: one group per week with its distance.
  const byWeek = sort.key === 'date'
  const groups = useMemo(() => {
    const visible = rows.slice(0, shown)
    if (!byWeek) return [{ key: 'all', label: null as string | null, rows: visible, weekKm: 0, weekRuns: 0 }]
    const all = new Map<string, RunSummary[]>()
    for (const r of rows) { const k = monday(r.date); all.set(k, [...(all.get(k) ?? []), r]) }
    const out: { key: string; label: string | null; rows: RunSummary[]; weekKm: number; weekRuns: number }[] = []
    for (const r of visible) {
      const k = monday(r.date)
      let g = out[out.length - 1]
      if (!g || g.key !== k) { g = { key: k, label: weekLabel(k, today), rows: [], weekKm: sumKm(all.get(k)!), weekRuns: all.get(k)!.length }; out.push(g) }
      g.rows.push(r)
    }
    return out
  }, [rows, shown, byWeek, today])

  // Headline: this week and the average of the four full weeks before it (all run types).
  const head = useMemo(() => {
    const thisWeek = monday(today)
    const from = format(addDays(parseISO(thisWeek), -28), 'yyyy-MM-dd')
    const week = runs.filter((r) => r.date >= thisWeek && r.date <= today)
    const four = runs.filter((r) => r.date >= from && r.date < thisWeek)
    const longest = runs.filter((r) => r.date >= from).reduce((m, r) => Math.max(m, r.km), 0)
    return { weekKm: sumKm(week), weekRuns: week.length, avgKm: sumKm(four) / 4, longest }
  }, [runs, today])

  // Efficiency bar is scaled within the current selection
  const effs = rows.map((r) => r.effMpb).filter((e): e is number => e != null)
  const effMin = percentile(effs, 0.05), effMax = percentile(effs, 0.95)
  const effW = (e: number) => 6 + 50 * (effMax > effMin ? Math.min(1, Math.max(0, (e - effMin) / (effMax - effMin))) : 0.5)

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === 'paceS' ? 1 : -1 }))
    setShown(PAGE)
  }

  const isRuns = sport === 'Läufe'
  const empty = !isLoading && !isError && runs.length === 0

  return (
    <div className="flex flex-col gap-6 pb-10">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground tabular-nums">
            {isRuns
              ? (isLoading ? 'Läufe werden geladen…' : `${rows.length} ${rows.length === 1 ? 'Lauf' : 'Läufe'} · ${fmtNum(sumKm(rows))} km`)
              : `${crossRows.length} Einheiten · ${fmtNum(crossRows.reduce((t, r) => t + r.minutes, 0) / 60, 1)} h`}
          </p>
          <h1 className="text-3xl font-semibold tracking-[-0.025em] md:text-4xl">{isRuns ? 'Läufe' : CROSS_SPORTS[sport].label}</h1>
        </div>
        {isRuns && runs.length > 0 && (
          <div className="flex flex-wrap gap-x-10 gap-y-4">
            <Metric value={fmtNum(head.weekKm, 1)} unit="km" label={`diese Woche · ${head.weekRuns} ${head.weekRuns === 1 ? 'Lauf' : 'Läufe'}`} />
            <Metric value={fmtNum(head.avgKm, 1)} unit="km" label="Ø pro Woche, 4 Wochen davor" />
            {head.longest > 0 && <Metric value={fmtNum(head.longest, 1)} unit="km" label="längster Lauf, 5 Wochen" />}
          </div>
        )}
      </header>

      {cross.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sport">
          {(['Läufe', ...CROSS_TYPES] as const).filter((s) => s === 'Läufe' || sportCounts[s]).map((s) => (
            <button key={s} aria-pressed={sport === s} onClick={() => { setSport(s); setShown(PAGE) }} className={chip(sport === s)}>
              {s === 'Läufe' ? 'Läufe' : CROSS_SPORTS[s].label} <span className="tabular-nums opacity-70">{s === 'Läufe' ? runs.length : sportCounts[s]}</span>
            </button>
          ))}
        </div>
      )}

      {!isRuns ? <CrossTrainingList rows={crossRows} today={today} /> : empty ? (
        <section className={cx(CARD, 'max-w-2xl space-y-3 p-6 md:p-8')}>
          <h2 className="text-xl font-semibold tracking-tight">Noch keine Läufe</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Verbinde eine Datenquelle oder lade Dateien von deiner Uhr hoch (FIT, GPX, TCX). Danach stehen hier deine Läufe, und der Plan rechnet mit dem, was du wirklich gelaufen bist.
          </p>
          <Link href={href('/settings#datenquellen')} className={BTN}>Datenquelle verbinden</Link>
        </section>
      ) : <>
        {runs.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lauftyp">
            {(['Alle', ...RUN_TYPES] as const).filter((t) => t === 'Alle' || counts[t]).map((t) => (
              <button key={t} aria-pressed={type === t} onClick={() => { setType(t); setShown(PAGE) }} className={chip(type === t)}>
                {t !== 'Alle' && <span className="h-2 w-2 rounded-full" style={{ background: RUN_KIND[t].color }} aria-hidden />}
                {t} <span className="tabular-nums opacity-70">{t === 'Alle' ? runs.length : counts[t]}</span>
              </button>
            ))}
          </div>
        )}

        {isError && <p className="text-sm" style={{ color: 'var(--color-text-red)' }}>Läufe konnten nicht geladen werden. Seite neu laden.</p>}
        {isLoading && <div className={cx(CARD, 'h-64 animate-pulse')} />}

        {/* Phones: one row per run, grouped by week */}
        {!isLoading && rows.length > 0 && (
          <div className={cx(CARD, 'overflow-hidden md:hidden')}>
            {groups.map((g) => (
              <section key={g.key}>
                {g.label && (
                  <div className="flex items-baseline justify-between gap-3 border-b border-border bg-muted/40 px-4 py-2 text-xs tabular-nums">
                    <span className="font-semibold text-foreground">{g.label}</span>
                    <span className="text-muted-foreground">{fmtNum(g.weekKm, 1)} km · {g.weekRuns} {g.weekRuns === 1 ? 'Lauf' : 'Läufe'}</span>
                  </div>
                )}
                <ul className="divide-y divide-border">
                  {g.rows.map((r) => (
                    <li key={r.id}>
                      <Link href={href(`/running/activities/${r.id}`)} className="relative flex items-center gap-3 py-3 pl-5 pr-3 tabular-nums active:bg-muted">
                        <span className="absolute inset-y-2 left-0 w-1 rounded-r-full" style={{ background: RUN_KIND[r.runType].color }} aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-medium">{format(parseISO(r.date), 'EEE d. MMM', { locale: de })}</span>
                            <span className="text-base font-semibold tracking-tight">{fmtNum(r.km, 1)} <span className="text-xs font-normal text-muted-foreground">km</span></span>
                          </span>
                          <span className="mt-0.5 flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                            <span>{r.runType}</span>
                            <span>{fmtPace(r.paceS)} /km · {fmtClock(r.movingS)}{r.hr ? ` · ${r.hr} bpm` : ''}</span>
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        {!isLoading && rows.length > 0 && (
          <div className={cx(CARD, 'hidden overflow-x-auto md:block')}>
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  {COLUMNS.map((c, i) => (
                    <th key={c.label} aria-sort={c.key && sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined} className={cx('py-3 font-medium whitespace-nowrap', i === 0 ? 'pl-6 pr-3' : 'px-3', i === COLUMNS.length - 1 && 'pr-6', c.align === 'right' && 'text-right')}>
                      {c.key ? (
                        <button onClick={() => toggleSort(c.key!)}
                          className={cx('inline-flex items-center gap-1 hover:text-foreground', sort.key === c.key && 'text-foreground')}>
                          {c.label}
                          {sort.key === c.key && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                        </button>
                      ) : c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <Fragment key={g.key}>
                    {g.label && (
                      <tr className="border-b border-border bg-muted/40 tabular-nums">
                        <th colSpan={COLUMNS.length} scope="colgroup" className="py-2 pl-6 pr-6 text-left text-xs font-normal">
                          <span className="font-semibold text-foreground">{g.label}</span>
                          <span className="ml-3 text-muted-foreground">{fmtNum(g.weekKm, 1)} km · {g.weekRuns} {g.weekRuns === 1 ? 'Lauf' : 'Läufe'}</span>
                        </th>
                      </tr>
                    )}
                    {g.rows.map((r) => (
                      <tr key={r.id} onClick={() => router.push(href(`/running/activities/${r.id}`))}
                        className="cursor-pointer border-b border-border tabular-nums transition-colors last:border-0 hover:bg-muted/60">
                        <td className="relative py-3 pl-6 pr-3 whitespace-nowrap">
                          <span className="absolute inset-y-2.5 left-0 w-1 rounded-r-full" style={{ background: RUN_KIND[r.runType].color }} aria-hidden />
                          <Link href={href(`/running/activities/${r.id}`)} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline">
                            {format(parseISO(r.date), byWeek ? 'EEE d. MMM' : 'EEE d. MMM yyyy', { locale: de })}
                          </Link>
                        </td>
                        <td className="px-3 py-3"><RunTypeTag type={r.runType} /></td>
                        <td className="px-3 py-3 text-right font-semibold whitespace-nowrap">{fmtNum(r.km, 1)} km</td>
                        <td className="px-3 py-3 text-right text-muted-foreground">{fmtClock(r.movingS)}</td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">{fmtPace(r.paceS)} /km</td>
                        <td className="px-3 py-3 text-right">{r.hr ?? '–'}</td>
                        <td className="px-3 py-3 text-right text-muted-foreground">{r.cadence ?? '–'}</td>
                        <td className="px-3 py-3 text-right text-muted-foreground whitespace-nowrap">{r.elevationM != null ? `${r.elevationM} m` : '–'}</td>
                        <td className="py-3 pl-3 pr-6 whitespace-nowrap">
                          {r.effMpb != null ? (
                            <span className="inline-flex items-center gap-2">
                              <span className="h-1.5 rounded-full" style={{ width: `${effW(r.effMpb)}px`, background: 'var(--color-icon-teal)' }} />
                              {fmtNum(r.effMpb, 2)}
                            </span>
                          ) : <span className="text-muted-foreground">–</span>}
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > shown && (
          <button onClick={() => setShown(shown + PAGE)} className={cx(BTN, 'self-center')}>
            Weitere {Math.min(PAGE, rows.length - shown)} von {rows.length - shown} anzeigen
          </button>
        )}
        {runs.length > 0 && (
          <p className="max-w-prose text-xs text-muted-foreground">
            Effizienz = Meter pro Herzschlag (Tempo geteilt durch Puls). Höher heißt: gleiches Tempo bei weniger Puls.
          </p>
        )}
      </>}
    </div>
  )
}

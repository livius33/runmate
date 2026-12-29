// Is this a plan a runner can follow? Written out in plain numbers, independent of the generator's constants on purpose:
// a wrong constant must show up here instead of being repeated. tests/plan/grid-check.ts covers the inner consistency.
import { differenceInCalendarDays, getISODay, parseISO } from 'date-fns'
import type { Draft } from '@/lib/plan/generator/draft'
import type { PlanSession } from '@/lib/plan/types'
import type { Weekday } from '@/lib/plan/athlete-profile'

const BROKEN = /NaN|undefined|Infinity|\[object|\bnull\b/
const run = (s: PlanSession) => s.type !== 'rest' && s.type !== 'race' && (s.km ?? 0) > 0
const MIN = { '10k': { long: 6, week: 12 }, half: { long: 11.5, week: 23 }, marathon: { long: 21, week: 39 } }
const MAX_LONG = { '10k': 24, half: 30, marathon: 38 }

// Texts anywhere in an answer that show a runner a broken value.
export function brokenTexts(x: unknown, path = ''): string[] {
  if (typeof x === 'string') return BROKEN.test(x) ? [`Text kaputt ${path}: ${x.slice(0, 160)}`] : []
  if (Array.isArray(x)) return x.flatMap((y, i) => brokenTexts(y, `${path}[${i}]`))
  if (x && typeof x === 'object') return Object.entries(x).flatMap(([k, y]) => brokenTexts(y, `${path}.${k}`))
  return []
}

export interface Known { today: string; raceDate: string; runDays: Weekday[]; weekKm: number; longestKm: number | null }

export function implausible(d: Draft, k: Known): string[] {
  const out: string[] = []
  const all = d.workouts.sessions, runs = all.filter(run)
  const weeks = d.days.weeks.map((w) => ({ ...w, runs: runs.filter((s) => s.date >= w.start && s.date <= w.end) }))
  const easy = d.paces.paces.easy, longPace = d.paces.paces.long ?? easy
  const peak = Math.max(...weeks.map((w) => w.km)), longest = Math.max(...runs.map((s) => s.km!))
  if (weeks[0].start <= k.today) out.push(`Planstart ${weeks[0].start} ist nicht in der Zukunft`)
  if (all.filter((s) => s.type === 'race').map((s) => s.date).join() !== k.raceDate) out.push('Renntag fehlt oder falsch')
  for (const s of runs) if (!k.runDays.includes(getISODay(parseISO(s.date)) as Weekday)) out.push(`${s.date}: Lauf an einem Tag, der nicht gewählt ist`)
  for (const s of runs) if (s.km! < 2) out.push(`${s.date}: ${s.km} km ist kein Lauf`)

  // Enough for the distance (a slow runner's long run may end after 2:40 h; a run that long already done last month counts) and not absurdly much.
  const m = MIN[d.distance], long = Math.min(m.long, (160 * 60) / longPace)
  if (longest < long && (k.longestKm ?? 0) < long) out.push(`zu wenig: längster Lauf ${longest} km für ${d.distance}`)
  if (peak < m.week && k.weekKm < m.week) out.push(`zu wenig: Spitze ${peak} km für ${d.distance}`)
  if (longest > (k.weekKm > 100 ? 38 : MAX_LONG[d.distance])) out.push(`zu viel: längster Lauf ${longest} km für ${d.distance}`)
  if ((longest * longPace) / 60 > 225) out.push(`zu lang: ${longest} km dauern ${Math.round((longest * longPace) / 60)} min`)
  if (peak > Math.max(k.weekKm * 2.2, k.weekKm + 1.5 * weeks.length)) out.push(`Spitze ${peak} km von ${k.weekKm} km aus`)

  // The first week is where they are today; after it no jumps, neither in the week nor in a single run.
  if (weeks[0].km > Math.max(k.weekKm * 1.2, k.weekKm + 3.5)) out.push(`erste Woche ${weeks[0].km} km bei ${k.weekKm} km heute`)
  weeks.forEach((w, i) => {
    const before = Math.max(k.weekKm, ...weeks.slice(Math.max(0, i - 4), i).map((x) => x.km))
    if (i && w.km > Math.max(before * 1.2, before + 3.5)) out.push(`Sprung in Woche ${i + 1}: ${before} → ${w.km} km`)
    if (w.runs.length > k.runDays.length) out.push(`Woche ${i + 1}: ${w.runs.length} Läufe bei ${k.runDays.length} Lauftagen`)
    if (i < weeks.length - 1 && !w.runs.length) out.push(`Woche ${i + 1} ist leer`)
    const top = Math.max(0, ...w.runs.map((s) => s.km!))
    if (w.runs.length > 2 && w.km > 15 && top > w.km * (i < weeks.length - 2 ? 0.6 : 0.7)) out.push(`Woche ${i + 1}: ein Lauf mit ${top} von ${w.km} km`)
  })
  runs.forEach((s) => {
    const prior = runs.filter((x) => x.date < s.date && differenceInCalendarDays(parseISO(s.date), parseISO(x.date)) <= 30).map((x) => x.km!)
    const inFirst30 = differenceInCalendarDays(parseISO(s.date), parseISO(weeks[0].start)) <= 30
    const base = Math.max(...prior, inFirst30 ? k.longestKm || k.weekKm / Math.min(k.runDays.length, 3) : 0, 0)
    if (s.km! > Math.max(base * 1.25, base + 3)) out.push(`${s.date}: ${s.km} km nach höchstens ${Math.round(base * 10) / 10} km in 30 Tagen`)
  })
  const last = weeks[weeks.length - 1]
  if (weeks.length > 2 && last.km > peak * 0.8) out.push(`Rennwoche ${last.km} km bei Spitze ${peak} km`)

  // Paces a human runs, easy slower than the race.
  const p = d.paces.racePaceS
  if (!(p >= 150 && p <= 720)) out.push(`Renntempo ${p} s/km`)
  if (!(easy > p * 0.98) || easy > 900) out.push(`locker ${easy} s/km bei Renntempo ${p} s/km`)
  return [...out, ...brokenTexts({ sessions: all, weeks: d.days.weeks, warnings: d.warnings, note: d.fitNote, recovery: d.recovery })]
}

// Lives a plan day by day: every morning the plan engine runs on what was "synced", then the runner does what the plan says,
// or what the scenario makes of it. Judged is what the plan asks of this runner on the day itself. Pure apart from the
// process scope (the engine looks the block up there).
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { setProcessScope } from '@/lib/scope'
import { registerLiveBlocks } from '@/lib/plan/blocks'
import { effectiveSessions, isHard } from '@/lib/plan/effective'
import { EMPTY_ENGINE, runEngine, type EngineState } from '@/lib/plan/engine'
import { paceToS, qualityKm } from '@/lib/plan/format'
import type { DatedRun } from '@/lib/plan/pace-check'
import type { Pause } from '@/lib/plan/pause'
import type { PlanSession, TrainingBlock } from '@/lib/plan/types'
import { acwr, acwrSeries, fitnessSeries, formOf } from '@/lib/analytics/load'
import { random } from '../../onboarding/simulation/people'
import type { Runner } from './runners'
import { retune, testResult } from '@/lib/plan/generator/retune'
import { raceTime } from '@/lib/plan/generator/vdot'
import type { Draft } from '@/lib/plan/generator/draft'
import type { Methodology } from '@/lib/plan/methodology/schema'
import type { Finding } from './score'

export const SCENARIOS = ['nach Plan', 'lässt 20 % aus', '7 Tage krank', 'zwei Longruns verpasst', 'lockere Läufe zu schnell', 'Urlaubswoche, nicht gemeldet', 'jede dritte harte Einheit fehlt', '16 Tage krank', 'schafft die Tempi nicht', 'läuft 25 % mehr'] as const
export type Scenario = (typeof SCENARIOS)[number]
export interface Life { scenario: Scenario; score: number; findings: Finding[]; log: string[]; changes: Record<string, number>; tuned: Record<string, string> | null; askedKm: number; planKm: number }

const day = (d: string, n: number) => format(addDays(parseISO(d), n), 'yyyy-MM-dd')
const isRun = (s?: PlanSession): s is PlanSession & { km: number } => !!s && s.type !== 'rest' && (s.km ?? 0) > 0

export function live(x: Runner, block: TrainingBlock, profile: Parameters<typeof setProcessScope>[1], easyS: number, seed: number, turn = 0, plan?: { draft: Draft; template: Methodology }): Life {
  const scenario = SCENARIOS[(x.id * 3 + Math.floor((x.id - 1) / 10) + turn) % SCENARIOS.length], r = random(seed * 31 + x.id)
  setProcessScope(`score-${x.id}`, profile); registerLiveBlocks([block])
  const race = block.race.date, start = block.planStart, len = differenceInCalendarDays(parseISO(race), parseISO(start))
  const at = (share: number) => { const d = day(start, Math.floor((len * share) / 7) * 7 + 2); return d }
  const sickDays = scenario === '7 Tage krank' ? 7 : scenario === '16 Tage krank' ? 16 : 0
  const sick = sickDays ? { from: at(0.5), to: day(at(0.5), sickDays - 1) } : null
  const holiday = scenario === 'Urlaubswoche, nicht gemeldet' ? { from: day(at(0.5), -2), to: day(at(0.5), 4) } : null
  const within = (d: string, w: { from: string; to: string } | null) => !!w && d >= w.from && d <= w.to
  const hrMax = 208 - 0.7 * x.age

  const rows: { date: string; km: number; s: number; hr: number }[] = x.person.runs.map((q) => ({ date: q.date, km: q.km, s: q.km * q.paceS, hr: hrMax * (q.race ? 0.92 : 0.72) }))
  const dated: DatedRun[] = []
  const findings: Finding[] = [], log: string[] = [], asked = new Map<string, PlanSession>()
  const lose = (code: string, points: number, text: string) => findings.push({ area: 'Anpassung', code, points, text })
  let state: EngineState = EMPTY_ENGINE, longs = 0, hards = 0, tuned: TrainingBlock | null = null

  for (let d = start; d <= race; d = day(d, 1)) {
    const result = plan && testResult({ block, sessions: effectiveSessions({}, state.overrides, { pauses: [], today: d }), runs: dated, today: d })
    if (plan && result) {
      const r = retune({ block, result, template: plan.template, distance: plan.draft.distance, profile: null, today: d })
      block = r.block; state = { ...state, overrides: r.edits(state.overrides) }; registerLiveBlocks([block])
      tuned = block; log.push(`${d} Testlauf: ${result.text} → ${JSON.stringify(block.paces)}`)
    }
    const now = parseISO(d), acts = rows.filter((q) => q.date < d).map((q, i) => ({ id: String(i), date: q.date, type: 'Run', sportType: 'Run', distanceM: q.km * 1000, durationS: Math.round(q.s), averageHr: q.hr, sufferScore: null }))
    const pauses: Pause[] = sick && d >= sick.from ? [{ id: 'k', kind: 'krank', from: sick.from, to: d > sick.to ? sick.to : null }] : []
    const ratio = acwr(acts as never, now).acwr
    const fitness = { tsb: formOf(fitnessSeries(acts as never, now).at(-1)), acwr: ratio > 0 ? ratio : null, acwrRecent: acwrSeries(acts as never, now) }
    const e = runEngine({ today: d, at: `${d}T05:30:00.000Z`, manual: {}, state, runs: dated, fitness, syncedThrough: day(d, -1), pauses })
    state = e.state
    for (const c of e.added) log.push(`${d} ${c.rule}${c.status === 'active' ? '' : ' (Hinweis)'}: ${c.reason}`)
    const s = effectiveSessions({}, state.overrides, { pauses, today: d }).find((q) => q.date === d)
    if (s) asked.set(d, s)
    if (!isRun(s) || s.type === 'race' || s.paused || within(d, sick) || within(d, holiday)) continue
    if (s.type === 'long') { longs++; if (scenario === 'zwei Longruns verpasst') { const w = Math.floor(differenceInCalendarDays(now, parseISO(start)) / 7) / (len / 7); if (w > 0.45 && w < 0.45 + 14 / len + 0.02) continue } }
    else if (isHard(s)) { hards++; if (scenario === 'jede dritte harte Einheit fehlt' && hards % 3 === 0) continue }
    if (scenario === 'lässt 20 % aus' && r.next() < 0.2) continue
    const q = s.pace ? Math.min(qualityKm(s), s.km) : 0, km = Math.round(s.km * (scenario === 'läuft 25 % mehr' ? 1.25 : 1) * (r.int(98, 103) / 100) * 10) / 10
    const fast = scenario === 'lockere Läufe zu schnell', slow = scenario === 'schafft die Tempi nicht' ? 25 : 0
    const easy = easyS * (fast ? 0.88 : 1), qS = q ? paceToS(s.pace!) + slow : 0
    const splits = Array.from({ length: Math.max(1, Math.round(km)) }, (_, i) => { const warm = Math.floor((Math.round(km) - q) * 0.6); return i >= warm && i < warm + q ? qS : easy })
    if (s.testKm) { const p = raceTime(x.vdot, s.testKm * 1000) / s.testKm, from = Math.max(0, Math.floor((splits.length - s.testKm) * 0.6)); for (let i = from; i < from + s.testKm && i < splits.length; i++) splits[i] = p }
    const total = q * qS + (km - q) * easy, hrOf = (p: number) => Math.round(hrMax * (p < easy ? 0.88 : fast ? 0.82 : 0.72))
    rows.push({ date: d, km, s: total, hr: Math.round((q * hrMax * 0.88 + (km - q) * hrMax * (fast ? 0.82 : 0.72)) / km) })
    dated.push({ id: d, date: d, km, paceS: Math.round(total / km), avgHr: rows.at(-1)!.hr, splitPacesS: splits.map(Math.round), splitHrs: splits.map(hrOf) } as DatedRun)
  }

  // ── What the plan asked on the day, against what the runner had really done before ──
  const done = (d: string, back: number) => rows.filter((q) => q.date < d && q.date >= day(d, -back))
  const base = new Map(block.sessions.map((s) => [s.date, s]))
  let spikes = 0, jumps = 0, pairs = 0, worst = '', worstWeek = ''
  for (const [d, s] of asked) if (isRun(s) && s.type !== 'race') {
    const before = Math.max(0, ...done(d, 30).map((q) => q.km)), known = done(d, 60).length > 5
    if (known && s.km > Math.max(before * 1.2, before + 2.5)) { spikes++; worst ||= `${d}: ${s.km} km nach höchstens ${before} km in 30 Tagen` }
    if (dated.some((q) => q.date === d) && isHard(s) && isHard(asked.get(day(d, 1))) && asked.get(day(d, 1))?.type !== 'race') pairs++
  }
  for (let m = start; m < day(race, -7); m = day(m, 7)) {
    const want = [...asked].filter(([d]) => d >= m && d < day(m, 7)).reduce((t, [, s]) => t + (isRun(s) ? s.km : 0), 0)
    const ran = [1, 2, 3, 4].map((w) => done(day(m, -7 * (w - 1)), 7).reduce((t, q) => t + q.km, 0))
    if (done(m, 28).length > 6 && want > Math.max(...ran) * 1.2 + 3) { jumps++; worstWeek ||= `Woche ab ${m}: ${Math.round(want)} km nach höchstens ${Math.round(Math.max(...ran))} km` }
    if (holiday && m === day(holiday.to, 1) && want > Math.max(...ran.slice(1)) * 0.95) lose('Nach Urlaubswoche sofort voll', 12, `Woche nach der Pause: ${Math.round(want)} km (davor ${Math.round(Math.max(...ran.slice(1)))} km)`)
  }
  if (spikes) lose('Einzellauf-Sprung nach Ausfall', Math.min(25, 10 + 5 * spikes), `${spikes}×, ${worst}`)
  if (jumps) lose('Wochen-Sprung nach Ausfall', Math.min(25, 10 + 5 * jumps), `${jumps}×, ${worstWeek}`)
  if (pairs) lose('Harte Tage hintereinander nach Anpassung', Math.min(20, 8 * pairs), `${pairs}×`)
  const changes: Record<string, number> = {}
  for (const c of state.log) changes[`${c.rule}${c.status === 'info' ? ' (Hinweis)' : ''}`] = (changes[`${c.rule}${c.status === 'info' ? ' (Hinweis)' : ''}`] ?? 0) + 1
  const active = state.log.filter((c) => c.status === 'active')
  const weeks = len / 7
  if (scenario === 'nach Plan' && active.length > weeks / 6) lose('Bremst, obwohl alles nach Plan läuft', Math.min(35, active.length * 6), `${active.length} Eingriffe in ${Math.round(weeks)} Wochen: ${active.slice(0, 2).map((c) => c.reason).join(' | ')}`)
  if (scenario === 'lockere Läufe zu schnell' && !state.log.length) lose('Zu schnelle lockere Läufe bleiben unbemerkt', 25, `Puls ${Math.round(hrMax * 0.82)} statt ${Math.round(hrMax * 0.72)}, keine Reaktion in ${Math.round(weeks)} Wochen`)
  if (scenario === 'schafft die Tempi nicht' && !state.log.some((c) => c.rule === 'recalibrate')) lose('Verfehlte Tempi bleiben ohne Folge', 30, `alle Tempoblöcke 25 s/km zu langsam, keine Anpassung (${JSON.stringify(changes)})`)
  if (scenario === 'läuft 25 % mehr' && !active.length) lose('Dauerndes Mehr bleibt unbemerkt', 15, 'jeder Lauf 25 % länger, keine Reaktion')
  if (scenario === 'zwei Longruns verpasst') {
    const need = Math.max(0, ...block.sessions.filter((s) => s.type === 'long').map((s) => s.km ?? 0)), got = Math.max(0, ...dated.map((q) => q.km))
    if (got < need * 0.85) lose('Longrun-Aufbau nach Ausfall nicht nachgeholt', 15, `längster Lauf ${got} statt ${need} km`)
  }
  if (sick) {
    const back = day(sick.to, 1), first = [...asked].filter(([d, s]) => d >= back && d < day(back, 5) && isRun(s))
    if (first.some(([, s]) => isHard(s))) lose('Hart in den ersten 5 Tagen nach Krankheit', 25, first.map(([d, s]) => `${d} ${s.title} ${s.km}`).join(', '))
    if (sickDays > 14 && !state.log.length && race > back) log.push('16 Tage krank: Engine-Log leer')
  }
  if ([...asked.values()].some((s) => s.date >= day(race, -6) && s.type !== 'race' && (s.km ?? 0) > (base.get(s.date)?.km ?? 0) + 0.6)) lose('Mehr km in der Rennwoche als geplant', 15, '')
  const sum = (xs: Iterable<PlanSession>) => Math.round([...xs].reduce((t, s) => t + (isRun(s) && s.type !== 'race' && s.date <= race ? s.km : 0), 0))
  return { scenario, score: Math.max(0, 100 - findings.reduce((t, f) => t + f.points, 0)), findings, log, changes, tuned: (tuned as TrainingBlock | null)?.paces ?? null, askedKm: sum(asked.values()), planKm: sum(block.sessions) }
}

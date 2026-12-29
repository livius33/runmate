// One call for a whole draft (07-06): paces → week skeleton → days → workouts, from a season goal, a template, the
// plan start, the athlete profile and the measured inputs (with the runner's overrides). Every step's warnings are kept in
// order; any step's German error stops the draft. Pure.
import { addDays, format, parseISO } from 'date-fns'
import type { Distance, Methodology } from '../methodology/schema'
import { profileMaxKm, type AthleteProfile } from '../athlete-profile'
import { KIND_LABEL, type GoalKind, type SeasonGoal } from '@/lib/season/goals'
import { buildSkeleton, earliestRace, type Skeleton } from './skeleton'
import { availableRunDays, buildDays, type DaysPlan } from './days'
import { trainingPaces, type GoalFrom, type Paces } from './paces'
import { estimateGoal } from './goal-estimate'
import { buildWorkouts, type WorkoutPlan } from './workouts'
import type { MeasuredInputs } from './inputs'
import { compareFit, fitToRunDays, runDaysFit, tooFewDays } from './run-days'
import { NEEDED, carriedKm, couldReach, longLimitKm, reachesDistance } from './low-volume'
import { recoveryAfterRace } from './recovery'
import type { PlanSession, PlanWeek, RaceInfo } from '../types'
import type { Weekday } from '../athlete-profile'
import { kbDaysOf, placeStrength } from '../strength'

export interface DraftOverrides { currentKm?: number | null; provenKm?: number | null; peakKm?: number | null; longest30Km?: number | null; goalS?: number | null }
export interface DraftChoice {
  goal: SeasonGoal
  template: Methodology
  start: string
  profile: AthleteProfile | null
  measured: MeasuredInputs
  overrides?: DraftOverrides
  others?: Methodology[]           // every method the runner could pick; checks whether a shorter distance really works
}
export type InputField = { value: number | null; measured: number | null; override: boolean }
export interface Draft {
  ok: true
  distance: Distance
  inputs: { currentKm: InputField; provenKm: InputField; longest30Km: InputField; peakKm: InputField; goalS: InputField; currentKmSource: MeasuredInputs['currentKmSource']; longest30Source?: MeasuredInputs['longest30Source']; recentRace: MeasuredInputs['recentRace'] }
  goalFrom?: GoalFrom | null       // the goal time is an estimate from this source; missing or null = the runner's own
  fitNote?: string | null          // what the run days change about the method (run-days.ts); null = as written
  paces: Paces
  skeleton: Skeleton
  days: DaysPlan
  workouts: WorkoutPlan
  recovery?: { weeks: PlanWeek[]; sessions: PlanSession[] }   // after the race (07-22); missing in drafts saved before
  warnings: { step: 'Wochen' | 'Tage' | 'Einheiten'; text: string }[]
}
// What the runner can change to get a plan after all: the race (date, distance), the run days, the weekly km, the method,
// or start without a goal.
// 'distance' = 10 km, 'half' = half marathon.
export type DraftFix = 'race' | 'runDays' | 'weeklyKm' | 'method' | 'distance' | 'half' | 'base'
export type DraftResult = Draft | { ok: false; error: string; fix?: DraftFix; fixes?: DraftFix[] }   // fixes: several ways out, best first

export const GOAL_DISTANCE: Partial<Record<GoalKind, Distance>> = { marathon: 'marathon', half: 'half', '10k': '10k' }

// The draft, or why there is none. The last step is the gate: a plan that does not prepare its distance is refused.
export function generateDraft(c: DraftChoice): DraftResult {
  const d = buildDraft(c)
  if (d.ok) return tooShort(c, d) ?? d
  return d.fix === 'race' ? tooSoon(c, d) : d
}

const NEED_TEXT: Record<Distance, string> = { '10k': '10 km', half: 'einen Halbmarathon', marathon: 'einen Marathon' }
const LATER_WEEKS = 52                       // how far ahead a possible race date is looked for
const de = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')

function reached(d: Draft, template: Methodology) {
  const runs = d.workouts.sessions.filter((s) => s.type !== 'race' && s.type !== 'rest')
  const plan = { weekKm: Math.max(d.inputs.currentKm.value ?? 0, ...d.days.weeks.map((w) => w.km)), longKm: Math.max(d.inputs.longest30Source === 'estimate' ? 0 : d.inputs.longest30Km.value ?? 0, ...runs.map((s) => s.km ?? 0)) }
  const limit = longLimitKm(d.distance, template.week.long_run, d.paces.paces.long)
  return { ...plan, needLong: Math.min(NEEDED[d.distance].longKm, Math.floor(limit)), ok: reachesDistance(d.distance, plan, limit) }
}

const raceIn = (c: DraftChoice, weeks: number) => format(addDays(parseISO(c.goal.date), 7 * weeks), 'yyyy-MM-dd')
// The first later date (same weekday) whose plan passes the gate, or null within a year. Every date runmate names was
// calculated: a date from the method's minimum alone sent runners from one refusal to the next.
function laterRace(c: DraftChoice): string | null {
  const works = (w: number) => { const next = buildDraft({ ...c, goal: { ...c.goal, date: raceIn(c, w) } }); return next.ok && reached(next, c.template).ok }
  // Four-week steps first, then the weeks just before the first hit: a dozen plans instead of forty.
  let hit = 0
  for (let w = 4; w <= LATER_WEEKS && !hit; w += 4) if (works(w)) hit = w
  while (hit > 1 && hit % 4 !== 1 && works(hit - 1)) hit--
  return hit ? raceIn(c, hit) : null
}

// Would this runner get a plan for the shorter distance on the same day? Calculated with the method the form picks first.
function shorterWorks(c: DraftChoice, distance: Distance, all: Methodology[]): boolean {
  const best = all.filter((t) => t.distances.includes(distance) && t.phases.taper.weeks[distance] && c.goal.date >= earliestRace(t.phases.taper.weeks[distance]!, c.start))
    .map((t) => ({ t, fit: { ...runDaysFit(t, c.profile), longMinutes: t.week.long_run.max_minutes } })).sort((a, b) => compareFit(a.fit, b.fit))[0]
  if (!best) return false
  const d = buildDraft({ ...c, template: best.t, goal: { ...c.goal, kind: distance, goalS: null }, overrides: { ...c.overrides, goalS: null } })
  return d.ok && reached(d, best.t).ok
}

// Not even room for build-up and taper.
function tooSoon(c: DraftChoice, d: Extract<DraftResult, { ok: false }>): Extract<DraftResult, { ok: false }> {
  const later = laterRace(c)
  const km = c.overrides?.currentKm ?? c.measured.currentKm
  return {
    ok: false, fixes: ['race', 'base'],
    error: later ? `Bis zu diesem Rennen ist die Zeit zu kurz für Aufbau und Taper. Mit deinen ${de(km)} km pro Woche passt ein Rennen ab dem ${format(parseISO(later), 'd.M.yyyy')}. Wähle ein späteres Rennen oder starte ohne Ziel mit der Grundlage.` : d.error,
  }
}

// Why this plan is not enough and what works instead: a later race, a shorter one, or starting without a goal.
function tooShort(c: DraftChoice, d: Draft): Extract<DraftResult, { ok: false }> | null {
  const got = reached(d, c.template)
  if (got.ok) return null
  const need = NEEDED[d.distance], weeks = d.days.weeks.length
  // The runner's own daily limit can be the reason; more time would not help then.
  const p = c.profile
  if (p && (p.maxKmWeekday != null || p.maxKmWeekend != null)) {
    const free = buildDraft({ ...c, profile: { ...p, maxKmWeekday: null, maxKmWeekend: null } })
    if (free.ok && reached(free, c.template).ok) return {
      ok: false, fixes: ['base'],
      error: `Dein Tageslimit im Profil lässt höchstens ${de(got.longKm)} km am Stück und ${de(got.weekKm)} km pro Woche zu. Für ${NEED_TEXT[d.distance]} sind etwa ${got.needLong} km am Stück und ${need.weekKm} km pro Woche nötig. Erhöhe das Limit im Profil oder wähle eine kürzere Distanz.`,
    }
  }
  const later = laterRace(c)
  const from = { currentKm: d.inputs.currentKm.value!, longestKm: d.inputs.longest30Km.value ?? 0, weeks }
  const shorter = (d.distance === 'marathon' ? ['half', '10k'] as const : d.distance === 'half' ? ['10k'] as const : []).filter((x) => (c.others ? shorterWorks(c, x, c.others) : couldReach(x, from)))
  const ways = [later ? `ein Rennen ab dem ${format(parseISO(later), 'd.M.yyyy')}` : null, shorter.length ? `bis zu deinem Termin ${shorter.map((x) => (x === 'half' ? 'ein Halbmarathon' : '10 km')).join(' oder ')}` : null].filter(Boolean)
  const guessed = d.inputs.longest30Source === 'estimate' ? ' Bist du zuletzt schon länger gelaufen, trag deinen längsten Lauf im Profil ein.' : ''
  return {
    ok: false,
    error: `Mit ${de(from.currentKm)} km pro Woche reichen ${weeks} Wochen nicht für ${NEED_TEXT[d.distance]}. Der Plan käme nur auf ${de(got.weekKm)} km pro Woche und einen längsten Lauf von ${de(got.longKm)} km; nötig sind etwa ${need.weekKm} km und ein Lauf von ${got.needLong} km. `
      + (ways.length ? `Das passt zu dir: ${ways.join(', oder ')}.` : 'Bau zuerst ohne Ziel eine Grundlage auf, danach plant runmate das Rennen.') + guessed,
    fixes: [...(shorter.includes('half') ? ['half' as const] : []), ...(shorter.includes('10k') ? ['distance' as const] : []), ...(later ? ['race' as const] : []), 'base'],
  }
}

// Without the gate: for rebuilding the rest of a running plan, whose long runs may already be behind the runner.
export function buildDraft(c: DraftChoice): DraftResult {
  const distance = GOAL_DISTANCE[c.goal.kind]
  if (!distance) return { ok: false, error: `Für ${KIND_LABEL[c.goal.kind]} gibt es noch keine Vorlage.` }
  const few = tooFewDays(distance, availableRunDays(c.profile).length)
  if (few) return { ok: false, fix: 'runDays', error: few }
  const o = c.overrides ?? {}
  const field = (measured: number | null, override?: number | null): InputField =>
    override != null ? { value: override, measured, override: true } : { value: measured, measured, override: false }
  // No goal time: the plan is built for an estimate, and the draft says where it comes from.
  const guess = c.goal.goalS || o.goalS ? null : estimateGoal(distance, c.measured, c.profile)
  const inputs = {
    currentKm: field(c.measured.currentKm, o.currentKm), provenKm: field(c.measured.provenKm, o.provenKm),
    longest30Km: field(c.measured.longest30Km, o.longest30Km), peakKm: field(null, o.peakKm), goalS: field(c.goal.goalS || (guess?.goalS ?? null), o.goalS),
    currentKmSource: c.measured.currentKmSource, longest30Source: c.measured.longest30Source, recentRace: c.measured.recentRace,
  }
  const goalS = inputs.goalS.value!
  const goalFrom = guess?.from ?? null
  if (!inputs.currentKm.value) return { ok: false, fix: 'weeklyKm', error: 'Kein aktueller Wochenumfang bekannt: der Plan braucht einen Startwert. Trag ein, wie viele Kilometer du zurzeit pro Woche läufst.' }

  const given = { template: c.template, distance, raceDate: c.goal.date, raceName: c.goal.name, profile: c.profile, goalS, goalFrom, recentRace: c.measured.recentRace }
  const paces = trainingPaces(given)
  // The method follows the run days, not the other way round (week-layout.md 1.4).
  const fitNote = runDaysFit(c.template, c.profile).text
  const base = { ...given, template: fitToRunDays(c.template, c.profile, paces.paces.long, distance) }
  // More km than the run days can hold would make single runs absurd (300 km on two days): the plan starts lower.
  const holds = carriedKm(distance, base.template, availableRunDays(c.profile).length, paces.paces.long)
  const startKm = Math.min(inputs.currentKm.value, holds)
  const skeleton = buildSkeleton({
    ...base, start: c.start, currentKm: startKm, currentKmSource: o.currentKm != null ? 'manual' : c.measured.currentKmSource,
    provenKm: inputs.provenKm.value == null ? null : Math.min(inputs.provenKm.value, holds), peakKm: inputs.peakKm.value, experience: c.profile?.experience, age: c.profile?.age,
  })
  if (!skeleton.ok) return skeleton
  const days = buildDays(skeleton, { ...base, racePaceS: paces.racePaceS, longPaceS: paces.paces.long, longest30Km: inputs.longest30Km.value ?? 0, longest12mKm: c.measured.longest12mKm })
  if (!days.ok) return days
  const workouts = buildWorkouts(days, skeleton, base)
  if (!workouts.ok) return workouts
  const warnings = [
    ...(startKm < inputs.currentKm.value ? [{ step: 'Wochen' as const, text: `Mit ${availableRunDays(c.profile).length} Lauftagen passen höchstens ${de(startKm)} km in die Woche, ohne dass einzelne Läufe zu lang werden. Der Plan beginnt deshalb darunter statt bei ${de(inputs.currentKm.value)} km. Mehr Lauftage heben die Grenze an.` }] : []),
    ...skeleton.warnings.map((text) => ({ step: 'Wochen' as const, text })),
    ...days.warnings.map((text) => ({ step: 'Tage' as const, text })),
    ...workouts.warnings.map((text) => ({ step: 'Einheiten' as const, text })),
  ]
  const recovery = recoveryOf({ distance, days, workouts, paces, raceDate: c.goal.date, profile: c.profile })
  // Kettlebell markers after the workouts: the tests (Generalprobe) are placed there and keep 2 days free.
  const kb = markDraft({ weeks: days.weeks, sessions: workouts.sessions, recovery, raceDate: c.goal.date }, kbDaysOf(c.profile))
  return { ok: true, distance, inputs, goalFrom, fitNote, paces, skeleton, days, workouts: { ...workouts, sessions: kb.sessions }, recovery: kb.recovery, warnings }
}

// Markers on the draft's days and recovery weeks, by the same rules as every block (lib/plan/strength.ts).
function markDraft(d: { weeks: PlanWeek[]; sessions: PlanSession[]; recovery: { weeks: PlanWeek[]; sessions: PlanSession[] }; raceDate: string }, kbDays: Weekday[]) {
  const block = { id: 'draft', goalId: 'draft', race: { date: d.raceDate } as RaceInfo, planStart: d.weeks[0]?.start ?? d.raceDate, end: d.raceDate,
    weeks: [...d.weeks, ...d.recovery.weeks], sessions: [...d.sessions, ...d.recovery.sessions], rules: [], stopRules: [], levers: [] }
  const marked = new Map(placeStrength(block, kbDays).sessions.map((s) => [s.date, s]))
  return {
    sessions: d.sessions.map((s) => marked.get(s.date) ?? s),
    recovery: { ...d.recovery, sessions: d.recovery.sessions.map((s) => marked.get(s.date) ?? s) },
  }
}

// Recovery weeks after the race from the generated plan (07-22).
export function recoveryOf(d: Pick<Draft, 'distance' | 'days' | 'workouts' | 'paces'> & { raceDate: string; profile?: AthleteProfile | null }) {
  return recoveryAfterRace({ raceDate: d.raceDate, distance: d.distance, weeks: d.days.weeks, sessions: d.workouts.sessions,
    easyPaceS: d.paces.paces.easy, thresholdPaceS: d.paces.paces.threshold, maxKm: (date) => profileMaxKm(d.profile ?? null, date) })
}

// Paces from the first test run. A plan for a runner nothing is known about (goal-estimate.ts 'assumed') starts two weeks
// by feel; the test run at the end of them says how fast this runner is, and the rest of the plan gets its paces from it.
// Days, km and kind of every session stay. Without a test the easy runs answer two weeks later. Pure.
import { addDays, format, parseISO } from 'date-fns'
import type { AthleteProfile } from '../athlete-profile'
import type { Distance, Methodology } from '../methodology/schema'
import type { DatedRun } from '../pace-check'
import type { PlanSession, TrainingBlock } from '../types'
import { runPaceGoalS } from './goal-estimate'
import { PLAN_B } from './freeze'
import { RACE_KM, fmtPace, trainingPaces } from './paces'
import { FRACTION, raceTime, vdot } from './vdot'

export const RETUNE = {
  waitDays: 14,              // no test this long after its day: the runs since the start answer
  minRuns: 3, minRunKm: 2,   // … from at least this many runs
  testShare: 0.95,           // a neighbouring run counts as the test when its stretch is this much faster than the run
  paceS: [150, 720],         // a test outside this range (s/km) is a walk or a GPS error
} as const

// These runs followed the plan's easy pace, or the runner's feel: the middle of the easy range, so that a runner who did
// what the plan said keeps its paces.
const EASY_MID = (FRACTION.easyFast + FRACTION.easySlow) / 2
const day = (d: string, n: number) => format(addDays(parseISO(d), n), 'yyyy-MM-dd')
export interface TestResult { from: 'test' | 'runs'; goalS: number; text: string }

// The fastest `km` in a row of a run, s/km; null when the run has too few full splits.
export function fastestStretch(splits: number[], km: number): number | null {
  if (km < 1 || splits.length < km) return null
  const sums = splits.slice(0, splits.length - km + 1).map((_, i) => splits.slice(i, i + km).reduce((a, b) => a + b, 0))
  return Math.min(...sums) / km
}

// What the runs say about the open test of a block; null = nothing yet. `sessions` = the plan as shown (a moved test counts).
export function testResult(a: { block: TrainingBlock; sessions: PlanSession[]; runs: DatedRun[]; today: string }): TestResult | null {
  const { block, today } = a
  if (!block.openTest || today >= block.race.date) return null
  const D = block.race.distanceKm, clamp = (s: number) => Math.min(6 * 3600, Math.round(s / 60) * 60)
  const test = a.sessions.find((s) => s.testKm && s.date >= block.planStart && s.date <= block.race.date)
  if (test?.testKm) {
    // The run of the day itself; run a day early or late it counts once the day is over without one, and only when it was
    // clearly run as a test (its fastest stretch well ahead of the whole run), never the easy run next to it.
    const on = a.runs.filter((r) => r.date === test.date && r.date <= today)
    const near = on.length || today < day(test.date, 2) ? on : a.runs.filter((r) => [day(test.date, -1), day(test.date, 1)].includes(r.date)
      && r.paceS != null && (fastestStretch(r.splitPacesS, test.testKm!) ?? Infinity) < r.paceS * RETUNE.testShare)
    for (const r of near) {
      const p = fastestStretch(r.splitPacesS, test.testKm)
      if (p == null || p < RETUNE.paceS[0] || p > RETUNE.paceS[1]) continue
      return { from: 'test', goalS: clamp(raceTime(vdot(test.testKm * 1000, p * test.testKm), D * 1000)), text: `${test.testKm} km in ${fmtPace(p)}/km am ${format(parseISO(r.date), 'd.M.')}` }
    }
  }
  if (today < day(test && test.date > block.openTest ? test.date : block.openTest, RETUNE.waitDays)) return null
  const easy = a.runs.filter((r) => r.date >= block.planStart && r.date < today && r.km >= RETUNE.minRunKm && r.paceS != null
    && r.paceS >= RETUNE.paceS[0] && r.paceS <= RETUNE.paceS[1]).map((r) => r.paceS!).sort((x, y) => x - y)
  if (easy.length < RETUNE.minRuns) return null
  const p = easy[Math.floor(easy.length / 2)]
  return { from: 'runs', goalS: clamp(runPaceGoalS(p, D, EASY_MID)), text: `deine Läufe seit dem Start, im Mittel ${fmtPace(p)}/km` }
}

// One session with the new pace of its zone. A pace that is not the plan's own (edited by hand, moved to Plan B) stays.
const repace = (s: PlanSession, old: Record<string, string>, next: Record<string, string>): PlanSession => {
  const from = s.zone && old[s.zone], to = s.zone && next[s.zone]
  if (!from || !to || s.pace !== from) return s
  return { ...s, pace: to, ...(s.notes ? { notes: s.notes.split(`@ ${from}`).join(`@ ${to}`) } : {}) }
}

export interface Retuned { block: TrainingBlock; edits: (o: Record<string, PlanSession>) => Record<string, PlanSession> }
export function retune(a: { block: TrainingBlock; result: TestResult; template: Methodology; distance: Distance; profile: AthleteProfile | null; today: string }): Retuned {
  const { block, result, today } = a, D = RACE_KM[a.distance]
  // The test is the best evidence there is: no threshold or race time from the profile in between.
  const profile = a.profile && { ...a.profile, thresholdPaceS: null, fiveKS: null }
  const t = trainingPaces({ template: a.template, distance: a.distance, goalS: result.goalS, goalFrom: 'runs', profile, recentRace: null })
  const goalPaceS = Math.round(result.goalS / D), fallbackS = Math.round((result.goalS * PLAN_B) / 60) * 60, fallbackPaceS = Math.round(fallbackS / D)
  const old = block.paces ?? {}, next: Record<string, string> = { ...t.fmt, race: fmtPace(goalPaceS) }
  const line = (r: string) => (old.easy ? r.replace(`ca. ${old.easy}/km`, `ca. ${next.easy}/km`) : r)
    .replace(/^Renntempo .*$/, `Renntempo ${fmtPace(goalPaceS)}/km; Plan B ${fmtPace(fallbackPaceS)}/km.`)
  const { openTest: _done, ...rest } = block
  return {
    block: {
      ...rest, race: { ...block.race, goalS: result.goalS, goalPaceS, fallbackS, fallbackPaceS }, paces: next, rules: block.rules.map(line),
      sessions: block.sessions.map((s) => (s.date >= today ? repace(s, old, next) : s)),
    },
    edits: (o) => Object.fromEntries(Object.entries(o).map(([d, s]) => [d, d >= today ? repace(s, old, next) : s])),
  }
}

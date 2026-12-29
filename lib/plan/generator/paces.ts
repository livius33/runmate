// Training paces (07-13): one anchor (the race pace) and the template's pace profile. Every anchor becomes a VDOT
// (Daniels & Gilbert, vdot.ts): the goal time, the profile's threshold test, or a recent race. Templates with
// `paces.source: vdot` use Daniels' zones directly; for the others the template's offsets are read as the profile of a
// ~3:00-marathon runner and carried to the runner's VDOT zone by zone (level-neutral, no fixed s/km offsets).
// Plausibility warnings only. Research: methodologies/research/vdot-paces.md, paces.md 1.2. Pure.
import type { Distance, Methodology } from '../methodology/schema'
import { PACE_NAMES } from '../methodology/schema'
import type { AthleteProfile } from '../athlete-profile'
import { FRACTION, REPETITION_BELOW_INTERVALS_S, fractionOf, paceAt, racePaceAt, vdot } from './vdot'

// Where an estimated goal time comes from (goal-estimate.ts); the runner gave none.
export type GoalFrom = 'race' | 'profile' | 'runs' | 'assumed'
const GOAL_FROM: Record<GoalFrom, string> = {
  race: 'Ohne Zielzeit: das Renntempo ist aus deinem letzten Wettkampf geschätzt.',
  profile: 'Ohne Zielzeit: das Renntempo ist aus der Rennzeit in deinem Profil geschätzt.',
  runs: 'Ohne Zielzeit: das Renntempo ist aus dem Tempo deiner letzten Läufe geschätzt. Ein Testlauf in Woche 2–3 zeigt, ob es passt.',
  assumed: 'Ohne Zielzeit und ohne bekannte Rennzeit: die ersten zwei Wochen läufst du nach Gefühl. Der Testlauf am Ende von Woche 2 setzt deine Tempi; bis dahin sind sie eine vorsichtige Annahme.',
}

export interface PacesInput {
  template: Methodology
  distance: Distance
  goalS: number                                     // goal finish time, s
  goalFrom?: GoalFrom | null                        // set when goalS is an estimate
  profile: AthleteProfile | null
  recentRace?: { distanceKm: number; timeS: number; date: string } | null   // best recent race (≤ 6 months)
}
export interface Paces {
  racePaceS: number                                 // the anchor, s/km (rounded to the second)
  goalPaceS: number
  predictedPaceS: number | null                     // from the recent race
  source: 'goal_time' | 'threshold' | 'race'
  vdot: number                                      // the VDOT the paces are computed from
  easyBandS: [number, number]                       // easy range from that VDOT, fast end first (s/km)
  paces: Record<string, number>                     // every pace name → s/km
  fmt: Record<string, string>                       // the same as m:ss
  warnings: string[]
}

export const RACE_KM: Record<Distance, number> = { marathon: 42.195, half: 21.0975, '10k': 10 }
const RIEGEL = 1.06
const MARATHON_CORRECTION = 1.02                    // Riegel underestimates marathons from shorter races (approximation)
const GOAL_WARN =[0.03, 0.06]                      // goal faster than the prediction by more than 3 % / 6 %
const THRESHOLD_DIFF_S = 8
type PaceName = typeof PACE_NAMES[number]
// A template may leave names out; they fall back to the nearest defined pace.
const FALLBACK: Record<string, string[]> = {
  recovery: ['easy'], long: ['easy'], strides: ['intervals_vo2', 'threshold'], half_marathon_pace: ['threshold'],
  marathon_pace: ['half_marathon_pace', 'threshold'], intervals_vo2: ['threshold'], threshold: ['half_marathon_pace'], easy: ['long'],
}

export const fmtPace = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
const clock = (s: number) => { const r = Math.round(s); return `${Math.floor(r / 3600)}:${String(Math.floor((r % 3600) / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}` }

// Time over `distance` predicted from a race result: Riegel (1,06), +2 % for a marathon from ≤ HM (Vickers & Vertosick
// 2016). VDOT is used for the training zones only.
export function predictTimeS(race: { distanceKm: number; timeS: number }, distance: Distance) {
  const D = RACE_KM[distance]
  const t = race.timeS * Math.pow(D / race.distanceKm, RIEGEL)
  return distance === 'marathon' && race.distanceKm <= 21.1 ? t * MARATHON_CORRECTION : t
}

// The level the templates' offsets were written for: a 3:00 marathon (VDOT ≈ 53.5).
const REF_VDOT = vdot(42195, 3 * 3600)
const EASY_MID = (FRACTION.easyFast + FRACTION.easySlow) / 2
type Rule = (v: number) => number                    // VDOT → pace, s/km

// Daniels' zones (templates with source vdot).
// `anchor`: the race pace of the template's distance from the prediction path (goal or Riegel); it stays the M / HM
// pace, the zones E/T/I/R come from the VDOT.
function danielsRule(name: PaceName, distance: Distance, anchor: number): Rule {
  switch (name) {
    case 'easy': case 'long': return (v) => paceAt(v, EASY_MID)
    case 'recovery': return (v) => paceAt(v, FRACTION.easySlow)
    case 'marathon_pace': return distance === 'marathon' ? () => anchor : (v) => racePaceAt(v, RACE_KM.marathon)
    case 'half_marathon_pace': return distance === 'half' ? () => anchor : (v) => racePaceAt(v, RACE_KM.half)
    case 'threshold': return (v) => paceAt(v, FRACTION.threshold)
    case 'intervals_vo2': return (v) => paceAt(v, FRACTION.intervals)
    case 'strides': return (v) => paceAt(v, FRACTION.intervals) - REPETITION_BELOW_INTERVALS_S
  }
}

// Any other template: the offset puts the pace at the reference level; the rule keeps that relation at every level.
// Race-pace names stay on the race prediction (plus the template's small deviation from it at the reference level);
// the other names keep their fraction of VDOT.
function offsetRule(name: PaceName, off: Methodology['paces']['offsets'], distance: Distance): Rule {
  const srcName = (off[name] != null ? name : (FALLBACK[name] ?? []).find((n) => off[n as PaceName] != null)) as PaceName | undefined
  const D = RACE_KM[distance]
  if (srcName == null) return (v) => racePaceAt(v, D)
  const refPace = racePaceAt(REF_VDOT, D) + off[srcName]!
  if (srcName === 'marathon_pace' || srcName === 'half_marathon_pace') {
    const km = srcName === 'marathon_pace' ? RACE_KM.marathon : RACE_KM.half
    const corr = refPace - racePaceAt(REF_VDOT, km)
    return (v) => racePaceAt(v, km) + corr
  }
  const f = fractionOf(REF_VDOT, refPace)
  return (v) => paceAt(v, f)
}

export function trainingPaces(input: PacesInput): Paces {
  const t = input.template
  const D = RACE_KM[input.distance]
  const off = t.paces.offsets
  const warnings: string[] = []
  const goalPaceS = input.goalS / D
  const predictedS = input.recentRace ? predictTimeS(input.recentRace, input.distance) : null
  const predictedPaceS = predictedS == null ? null : predictedS / D

  let source: Paces['source'] = 'goal_time'
  let racePace = goalPaceS
  let fromGoal: string | null = null                // why the template's own source is missing; one hint, not two
  if (t.paces.source === 'threshold' && input.profile?.thresholdPaceS) {
    source = 'threshold'
    racePace = input.profile.thresholdPaceS - (off.threshold ?? 0)
  } else if (t.paces.source === 'vdot') {
    if (predictedPaceS != null) { source = 'race'; racePace = predictedPaceS; warnings.push('Tempi aus deinem letzten Wettkampf, auf die Zieldistanz umgerechnet (Riegel-Formel).') }
    else fromGoal = 'Kein Wettkampf aus den letzten 6 Monaten'
  } else if (t.paces.source === 'threshold') fromGoal = 'Kein Schwellentest im Profil'
  const racePaceS = Math.round(racePace)
  // VDOT: from the recent race itself (source 'race'), else from the anchor pace (goal or threshold test).
  const v = source === 'race' && input.recentRace ? vdot(input.recentRace.distanceKm * 1000, input.recentRace.timeS) : vdot(D * 1000, racePace * D)

  // Plausibility: goal vs. the prediction from a recent race; threshold test vs. that prediction; nothing measured.
  if (input.goalFrom && source !== 'race') warnings.push(GOAL_FROM[input.goalFrom])
  if (predictedPaceS != null && predictedS != null) {
    const faster = input.goalFrom ? 0 : 1 - goalPaceS / predictedPaceS
    const pct = Math.round(faster * 100)
    if (faster > GOAL_WARN[1]) warnings.push(`Ziel ${clock(input.goalS)} liegt ${pct} % über deiner aktuellen Form (${clock(predictedS)}) – Plan B prüfen.`)
    else if (faster > GOAL_WARN[0]) warnings.push(`Ziel ${clock(input.goalS)} liegt ${pct} % über deiner aktuellen Form (${clock(predictedS)}).`)
    const tt = input.profile?.thresholdPaceS
    if (tt && off.threshold != null && Math.abs(tt - (predictedPaceS + off.threshold)) > THRESHOLD_DIFF_S) {
      warnings.push(`Schwellentest (${fmtPace(tt)}) und Wettkampf (${fmtPace(predictedPaceS + off.threshold)}) passen nicht zusammen.`)
    }
  } else if (input.goalFrom) {
    fromGoal = null
  } else if (fromGoal) {
    warnings.push(`${fromGoal}: die Tempi kommen aus deiner Zielzeit. Ein Testlauf in Woche 2–3 zeigt, ob sie passen.`)
    fromGoal = null
  } else if (!input.profile?.thresholdPaceS) warnings.push('Keine aktuelle Zeit: Tempi aus der Zielzeit – Test in Woche 2–3 einplanen.')
  if (fromGoal && !input.goalFrom) warnings.push(`${fromGoal}: die Tempi kommen aus deiner Zielzeit.`)

  const paces: Record<string, number> = {}
  for (const name of PACE_NAMES) {
    const rule = t.paces.source === 'vdot' ? danielsRule(name, input.distance, racePace) : offsetRule(name, off, input.distance)
    paces[name] = Math.round(rule(v))
  }
  const fmt = Object.fromEntries(Object.entries(paces).map(([k, x]) => [k, fmtPace(x)]))
  const easyBandS: [number, number] = [Math.round(paceAt(v, FRACTION.easyFast)), Math.round(paceAt(v, FRACTION.easySlow))]
  return { racePaceS, goalPaceS, predictedPaceS, source, vdot: v, easyBandS, paces, fmt, warnings }
}

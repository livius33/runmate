// The finish time a plan is built for when the runner gave none (the goal time is optional). Best source first: a recent
// race, the race time from the profile, the pace of the recent runs, else a careful assumption that the draft names as
// one. Research: methodologies/research/paces.md 1.2, vdot-paces.md 1.1. Pure.
import type { Distance } from '../methodology/schema'
import { THRESHOLD_FROM_RACE_S, type AthleteProfile } from '../athlete-profile'
import type { MeasuredInputs } from './inputs'
import { RACE_KM, predictTimeS, type GoalFrom } from './paces'
import { FRACTION, fractionOf, raceTime } from './vdot'

const MAX_S = 6 * 3600                              // the longest goal time the season accepts

// Nothing known about the pace: a careful VDOT from the weekly km and the age. The km are the best hint there is (they go
// with the marathon time, research experience-levels.md 1); the curve and 0.8 % a year from 40 are conventions, set rather
// low: too slow costs little in two weeks, too fast hurts. A stated beginner only lowers it (experience-levels.md 3).
const VDOT_BY_KM: [number, number][] = [[0, 26], [10, 28], [20, 32], [40, 38], [60, 43], [80, 48], [100, 52], [130, 56]]
const AGE_FROM = 40, AGE_LOSS = 0.008, NOVICE_MAX = 32, LOWEST = 22
export function assumedVdot(profile: Pick<AthleteProfile, 'age' | 'weeklyKm' | 'experience'> | null, km = profile?.weeklyKm ?? 0): number {
  const i = VDOT_BY_KM.findIndex(([k]) => k > km)
  const [a, b] = i < 0 ? [VDOT_BY_KM.at(-1)!, VDOT_BY_KM.at(-1)!] : [VDOT_BY_KM[Math.max(0, i - 1)], VDOT_BY_KM[i]]
  const v = a === b ? a[1] : a[1] + ((b[1] - a[1]) * (km - a[0])) / (b[0] - a[0])
  const capped = profile?.experience === 'novice' ? Math.min(v, NOVICE_MAX) : v
  return Math.max(LOWEST, capped * (1 - Math.max(0, (profile?.age ?? 0) - AGE_FROM) * AGE_LOSS))
}
// Race time from the pace of easy runs, read as the fast end of the easy range: rather a little too slow than too fast.
export const runPaceGoalS = (paceS: number, km: number, fraction: number = FRACTION.easyFast) => raceTime(fractionOf(1, paceS) / fraction, km * 1000)

const toMinute = (s: number) => Math.min(MAX_S, Math.round(s / 60) * 60)

export function estimateGoal(distance: Distance, measured: Pick<MeasuredInputs, 'recentRace' | 'runPaceS'> & { currentKm?: number }, profile: AthleteProfile | null): { goalS: number; from: GoalFrom } {
  const D = RACE_KM[distance]
  if (measured.recentRace) return { goalS: toMinute(predictTimeS(measured.recentRace, distance)), from: 'race' }
  if (profile?.fiveKS) return { goalS: toMinute(predictTimeS({ distanceKm: 5, timeS: profile.fiveKS }, distance)), from: 'profile' }
  // The onboarding stored the threshold pace from a race; the same convention leads back to a race pace.
  if (profile?.thresholdPaceS) return { goalS: toMinute((profile.thresholdPaceS - THRESHOLD_FROM_RACE_S(D)) * D), from: 'profile' }
  if (measured.runPaceS) return { goalS: toMinute(runPaceGoalS(measured.runPaceS, D)), from: 'runs' }
  return { goalS: toMinute(raceTime(assumedVdot(profile, measured.currentKm || undefined), D * 1000)), from: 'assumed' }
}

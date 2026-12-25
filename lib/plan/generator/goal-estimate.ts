// The finish time a plan is built for when the runner gave none (the goal time is optional). Best source first: a recent
// race, the race time from the profile, the pace of the recent runs, else a careful assumption that the draft names as
// one. Research: methodologies/research/paces.md 1.2, vdot-paces.md 1.1. Pure.
import type { Distance } from '../methodology/schema'
import { THRESHOLD_FROM_RACE_S, type AthleteProfile } from '../athlete-profile'
import type { MeasuredInputs } from './inputs'
import { RACE_KM, predictTimeS, type GoalFrom } from './paces'
import { FRACTION, VDOT_TABLE_MIN, fractionOf, raceTime } from './vdot'

const MAX_S = 6 * 3600                              // the longest goal time the season accepts
const toMinute = (s: number) => Math.min(MAX_S, Math.round(s / 60) * 60)

export function estimateGoal(distance: Distance, measured: Pick<MeasuredInputs, 'recentRace' | 'runPaceS'>, profile: AthleteProfile | null): { goalS: number; from: GoalFrom } {
  const D = RACE_KM[distance]
  if (measured.recentRace) return { goalS: toMinute(predictTimeS(measured.recentRace, distance)), from: 'race' }
  if (profile?.fiveKS) return { goalS: toMinute(predictTimeS({ distanceKm: 5, timeS: profile.fiveKS }, distance)), from: 'profile' }
  // The onboarding stored the threshold pace from a race; the same convention leads back to a race pace.
  if (profile?.thresholdPaceS) return { goalS: toMinute((profile.thresholdPaceS - THRESHOLD_FROM_RACE_S(D)) * D), from: 'profile' }
  // Read as the fast end of the easy range: rather a little too slow than too fast.
  if (measured.runPaceS) return { goalS: toMinute(raceTime(fractionOf(1, measured.runPaceS) / FRACTION.easyFast, D * 1000)), from: 'runs' }
  return { goalS: toMinute(raceTime(VDOT_TABLE_MIN, D * 1000)), from: 'assumed' }
}

// Runners with few weekly km, and the last check of every plan (methodologies/research/low-volume.md). Percent rules are
// written for runners who already train a lot: 10 % of 5 km is nothing, so a plan could never leave its start. Below the
// targets here the week grows in km instead, the long run may take a larger share, and runs may be shorter.
// `reachesDistance` is the gate: a plan that does not prepare the distance is refused, never shown with a hint. Pure.
import type { Distance } from '../methodology/schema'
import { SAFETY } from '../methodology/safety'

export const LOW = {
  // Growth in km per week while below `targetKm`: `net` on average (lighter weeks included), `step` against the last load week.
  fromKm: 40,                              // runners from here on keep the template's percent rules
  lowKm: 20,
  under: { net: 1.5, step: 2.5 },          // below 20 km per week
  above: { net: 2, step: 3 },
  targetKm: { '10k': 25, half: 40, marathon: 56 } as Record<Distance, number>,   // up to here km steps count, then the template's percents
  freeKm: 25,                              // past twice today's km (at least this) the week grows by `beyond` km only
  beyond: 1.5,
  qualityFromKm: 20,                       // hard sessions from this week volume
  spikeKm: 1.5,                            // the long run may always grow by 1.5 km (10 % of a 4-km run is less than a step)
}

// Largest long-run share by distance: full up to `lowKm` per week, down to the template's share at `fullKm`.
export const LONG_SHARE: Record<Distance, { max: number; lowKm: number; fullKm: number }> = {
  '10k': { max: 0.4, lowKm: 32, fullKm: 64 },
  half: { max: 0.45, lowKm: 40, fullKm: 72 },
  marathon: { max: SAFETY.longRunShareLow, lowKm: 56, fullKm: 96 },
}

// Someone who runs nothing yet, or next to nothing, starts without a goal at this many km a week: two or three short runs.
export const BASE_START_KM = 5

// Shortest run in a week of this volume.
export const minRunKm = (weekKm: number) => (weekKm < 15 ? 2 : weekKm < 25 ? 3 : 5)

const rate = (km: number) => (km < LOW.lowKm ? LOW.under : LOW.above)
// Most km for the next load week after one of `km`.
export const nextLoadKm = (km: number, ramp: number, distance: Distance) =>
  Math.max(km * (1 + ramp), Math.min(km + rate(km).step, LOW.targetKm[distance]))
// Weekly km a low-volume runner can reach in `weeks` weeks, never above the target. More time gives more volume.
export function lowVolumePeak(currentKm: number, weeks: number, distance: Distance): number {
  let k = currentKm
  if (currentKm >= LOW.fromKm) return currentKm
  const free = Math.max(LOW.freeKm, currentKm * SAFETY.peakOverBaseMax)
  for (let i = 0; i < weeks; i++) k += k < free ? rate(k).net : LOW.beyond
  return Math.min(k, LOW.targetKm[distance])
}

// What prepares the distance: the long run and the biggest week. The gate lets a plan pass from GATE of it.
const GATE = 0.9
export const NEEDED: Record<Distance, { longKm: number; weekKm: number }> = {
  '10k': { longKm: 7, weekKm: 14 }, half: { longKm: 14, weekKm: 26 }, marathon: { longKm: 25, weekKm: 44 },
}
// Longest run a method allows this runner. Its time limit is a rule for faster runners: at 8 min/km, 150 minutes are 18 km,
// too little for a marathon. Up to the km the distance needs, a slow runner may therefore run for `LONG_MINUTES`.
const LONG_MINUTES: Record<Distance, number> = { '10k': 75, half: 165, marathon: 195 }
export function longLimitKm(distance: Distance, rule: { max_km: number; max_minutes: number }, paceS: number): number {
  const inTime = (min: number) => (min * 60) / paceS
  return Math.min(rule.max_km, Math.max(inTime(rule.max_minutes), Math.min(NEEDED[distance].longKm, inTime(LONG_MINUTES[distance]))))
}
// Most km a week can hold on these run days: the long run at its limit, every other run at most 80 % of it or 90 minutes.
const OTHER_RUN = { share: 0.8, minutes: 90 }
export const longestOtherKm = (longKm: number, paceS: number) => Math.max(longKm * OTHER_RUN.share, (OTHER_RUN.minutes * 60) / paceS)
export function carriedKm(distance: Distance, t: { week: { long_run: { max_km: number; max_minutes: number } } }, days: number, paceS: number): number {
  const long = longLimitKm(distance, t.week.long_run, paceS)
  return Math.floor(long + (days - 1) * longestOtherKm(long, paceS))
}
// `limitKm`: longLimitKm of this runner; reaching it counts.
export function reachesDistance(distance: Distance, plan: { longKm: number; weekKm: number }, limitKm = Infinity): boolean {
  const n = NEEDED[distance]
  return plan.weekKm >= GATE * n.weekKm && plan.longKm >= GATE * Math.min(n.longKm, Math.floor(limitKm))
}

// Rough answer to "would another distance work?" for the way out of a refusal; the real plan decides afterwards.
export function couldReach(distance: Distance, i: { currentKm: number; longestKm: number; weeks: number }): boolean {
  const build = i.weeks - 3                    // without taper and the first week
  const weekKm = Math.max(i.currentKm, lowVolumePeak(i.currentKm, build, distance))
  const longKm = Math.min(weekKm * LONG_SHARE[distance].max, Math.max(i.longestKm, minRunKm(i.currentKm)) + build * LOW.spikeKm * 0.6)
  return build > 0 && reachesDistance(distance, { weekKm, longKm })
}

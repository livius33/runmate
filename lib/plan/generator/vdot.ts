// VDOT after Daniels & Gilbert (1979) and the training paces derived from it. Pure.
// Research: methodologies/research/vdot-paces.md (equations, fitted fractions, reference table).

// Oxygen cost of running at v (m/min), ml/kg/min.
export const vo2 = (v: number) => -4.60 + 0.182258 * v + 0.000104 * v * v
// Fraction of VO2max sustainable for t minutes.
export const pctMax = (t: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t)

// VDOT of a performance: distance in m, time in s.
export function vdot(distanceM: number, timeS: number): number {
  const t = timeS / 60
  return vo2(distanceM / t) / pctMax(t)
}

// Inverse of vo2: speed in m/min at an oxygen cost.
const speedAtCost = (cost: number) => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (4.60 + cost))) / (2 * 0.000104)

// Pace (s/km) at which the oxygen cost is `fraction` of VDOT.
export const paceAt = (v: number, fraction: number) => 60000 / speedAtCost(fraction * v)

// Inverse of paceAt: the fraction of `v` a pace (s/km) costs.
export const fractionOf = (v: number, paceS: number) => vo2(60000 / paceS) / v

// Race time (s) over distanceM that a VDOT predicts (bisection; vdot() falls with time over this range).
export function raceTime(v: number, distanceM: number): number {
  let lo = distanceM / 10        // 10 m/s
  let hi = distanceM * 1.5       // 0.67 m/s
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (vdot(distanceM, mid) > v) lo = mid; else hi = mid
  }
  return (lo + hi) / 2
}
export const racePaceAt = (v: number, distanceKm: number) => raceTime(v, distanceKm * 1000) / distanceKm

// Daniels' fractions of VDOT (fitted to his table; research vdot-paces.md 1.1 / 4).
export const FRACTION = { easyFast: 0.70, easySlow: 0.62, threshold: 0.88, intervals: 0.98 } as const
export const REPETITION_BELOW_INTERVALS_S = 15   // R = I − 6 s per 400 m
export const VDOT_TABLE_MIN = 30                 // below: computed from the formula, not published

export interface VdotZones {
  vdot: number
  easyFast: number; easySlow: number; marathon: number; half: number
  threshold: number; intervals: number; repetition: number   // s/km, unrounded
}
export function zonesOf(v: number): VdotZones {
  const intervals = paceAt(v, FRACTION.intervals)
  return {
    vdot: v,
    easyFast: paceAt(v, FRACTION.easyFast), easySlow: paceAt(v, FRACTION.easySlow),
    marathon: racePaceAt(v, 42.195), half: racePaceAt(v, 21.0975),
    threshold: paceAt(v, FRACTION.threshold), intervals, repetition: intervals - REPETITION_BELOW_INTERVALS_S,
  }
}
// Plausibility check: Daniels' threshold is about the pace of a one-hour race, so it lies between the VDOT race paces
// for 15 km and the half marathon (±3 s) as long as 15 km take at most ~75 min (VDOT ≳ 41). For slower runners the
// 15 km pace falls behind the one-hour effort (published table: VDOT 30 T 384 vs 15 km 390 s/km), so only the upper
// bound (half-marathon pace) applies there.
export function thresholdBetween15kAndHm(v: number): boolean {
  const t = paceAt(v, FRACTION.threshold)
  const slowOk = t <= racePaceAt(v, 21.0975) + 3
  return raceTime(v, 15000) <= 75 * 60 ? slowOk && t >= racePaceAt(v, 15) - 3 : slowOk
}
// Zones for a race result (distance in m, time in s).
export const vdotPaces = (timeS: number, distanceM: number): VdotZones => zonesOf(vdot(distanceM, timeS))

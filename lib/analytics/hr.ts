// One heart-rate model for the whole app, derived from the runner's profile (lib/profile.ts, read through lib/scope.ts).
// Never hard-code HR values: call hrZones(), hrMax(), raceHr() — they follow the user whose request this is.
import { currentScope } from '@/lib/scope'
import type { ResolvedProfile } from '@/lib/profile'

export interface HrZone { zone: number; name: string; label: string; min: number; max: number }
type HrModel = Pick<ResolvedProfile, 'hrMax' | 'hrRest' | 'lthr' | 'zoneModelUsed'> & Partial<Pick<ResolvedProfile, 'zones'>>

const profile = (): HrModel => currentScope().profile
export const hrMax = (p: HrModel = profile()) => p.hrMax
export const hrRest = (p: HrModel = profile()) => p.hrRest

const NAMES = [['Z1', 'Regeneration'], ['Z2', 'Grundlage'], ['Z3', 'Aerob'], ['Z4', 'Schwelle'], ['Z5', 'VO2max']] as const
// Zone limits as shares of the anchor. 'hrmax': Z3/Z4 = 0.87, Z4/Z5 = 0.92 (Seiler 2010, Daniels 2014, measured VT2);
// Z1/Z2 = 0.70, Z2/Z3 = 0.80 (Daniels' easy band, mean VT1) — research/hr-zones-default.md §2 (was 0.65/0.71/0.775/0.85).
// 'lthr': Friel's running zones as shares of lactate-threshold HR (Friel 2009, "A Quick Guide to Setting Zones",
// trainingbible.com / TrainingPeaks; The Triathlete's Training Bible, 3rd ed.): Z1 < 85, Z2 85–89, Z3 90–94, Z4 95–99,
// Z5 ≥ 100 % (5a–c merged) — research/hr-model.md §3.2. Not Friel's bike shares.
const SHARES = { hrmax: [0.70, 0.80, 0.87, 0.92], lthr: [0.85, 0.90, 0.95, 1.0] } as const

// Engine caps (easy runs, threshold blocks) use own/Garmin zone floors only inside these windows (shares of HFmax,
// hr-zones-default.md §4.2); outside them the default shares apply, so a typo or a generic 60–70 % Garmin Z2 cannot drive the plan.
// The easy window starts at 0.72, not 0.65: the default Z1/Z2 border is 0.70, so an easy-run cap below ~0.72 would sit
// inside Z1 and flag nearly every easy run (a generic Garmin Z2 top of 0.70 must fall back, not become the cap).
const EASY_WINDOW = [0.72, 0.85] as const
const THRESHOLD_WINDOW = [0.85, 0.97] as const
const inWindow = (bpm: number, w: readonly [number, number], hrMax: number) => bpm >= w[0] * hrMax && bpm <= w[1] * hrMax

// Own or Garmin limits (profile.zones: lower limits of Z2..Z5, already validated by resolveProfile) win over the model.
export function zonesFor(p: HrModel): readonly HrZone[] {
  const model = p.zoneModelUsed
  const anchor = model === 'lthr' ? p.lthr! : p.hrMax
  const limits = [0, ...(p.zones?.floors ?? SHARES[model].map((s) => Math.round(anchor * s))), 999]
  return NAMES.map(([name, label], i) => ({ zone: i + 1, name, label, min: limits[i], max: limits[i + 1] }))
}

const memo = new WeakMap<object, readonly HrZone[]>()
// The zones of this request's user.
export function hrZones(p: HrModel = profile()): readonly HrZone[] {
  let z = memo.get(p)
  if (!z) { z = zonesFor(p); memo.set(p, z) }
  return z
}

// The engine's easy-run HR cap: Z2 max (own floor f3 only inside its window, else the default share), and the cap of
// threshold/faster blocks: Z4 max (own floor f5 only inside its window). `fallback` says an own cap was not usable.
export function easyHrCap(p: HrModel = profile()): number {
  const z = hrZones(p)[1].max
  return p.zones && !inWindow(z, EASY_WINDOW, p.hrMax) ? Math.round(p.hrMax * SHARES.hrmax[1]) : z
}
export function thresholdHrCap(p: HrModel = profile()): number {
  const z = hrZones(p)[3].max
  return p.zones && !inWindow(z, THRESHOLD_WINDOW, p.hrMax) ? Math.round(p.hrMax * SHARES.hrmax[3]) : z
}
// Which engine caps ignore an own/Garmin floor because it lies outside its window (for the UI note).
export function capFallbacks(p: HrModel = profile()): { easy: boolean; threshold: boolean } {
  return { easy: !!p.zones && easyHrCap(p) !== hrZones(p)[1].max, threshold: !!p.zones && thresholdHrCap(p) !== hrZones(p)[3].max }
}

// Race-pace block HR per race distance (research paces.md §2.1): below `cap` = on course, from `hard` = too hard.
// Shares of HFmax in every zone model, independent of the zones (hr-zones-default.md §3.2);
// marathon 0.87 = the default Z3/Z4 border (Billat measured 87–91 % HFmax over the race, hr-zones-default.md §3.3). `hard` is always 5 beats above `cap`.
export function raceHr(distanceKm: number, p: HrModel = profile()): { cap: number; hard: number } {
  const share = distanceKm > 30 ? 0.87 : distanceKm > 15 ? 0.89 : 0.925
  const cap = Math.round(p.hrMax * share)
  return { cap, hard: cap + 5 }
}

// The HR cap of a paced block in a block preparing `race`: race-pace work (marathon: also anything slower than race
// pace; shorter races: up to 5 s/km slower) → the race cap; faster or threshold work → the threshold cap (Z4 max).
export const isRacePaceWork = (paceS: number, race: { distanceKm: number; goalPaceS: number }) =>
  race.distanceKm > 30 ? paceS >= race.goalPaceS : paceS >= race.goalPaceS && paceS <= race.goalPaceS + 5
export function blockHrCap(paceS: number, race: { distanceKm: number; goalPaceS: number }) {
  return isRacePaceWork(paceS, race) ? raceHr(race.distanceKm).cap : thresholdHrCap()
}

export function zoneIndex(bpm: number) {
  return hrZones().findIndex((z) => bpm >= z.min && bpm < z.max)
}

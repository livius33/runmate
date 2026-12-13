// A plan session as watch steps: warm-up, repetitions, recoveries and cool-down with a pace or heart-rate range. The
// one description both exports share (fit.ts, intervals.icu). Targets come from the same places as the Today card
// (blockPaces, hrZones, racePlan). Pure.
import { easyHrCap, hrZones } from '@/lib/analytics/hr'
import { raceOf } from '@/lib/plan/blocks'
import { fitSession, sessionStructure, stridesCount } from '@/lib/plan/structure'
import { racePlan, type PlanKind } from '@/lib/plan/race-day'
import { fmtKm, paceToS } from '@/lib/plan/format'
import type { PlanSession } from '@/lib/plan/types'

export type Target =
  | { kind: 'pace'; fastS: number; slowS: number }    // s/km
  | { kind: 'hr'; min: number; max: number }          // bpm
  | { kind: 'open' }
export type Intensity = 'active' | 'warmup' | 'cooldown' | 'recovery' | 'interval'
export interface Step { kind: 'step'; name: string; meters?: number; seconds?: number; target: Target; intensity: Intensity }
export interface Repeat { kind: 'repeat'; times: number; steps: Step[] }
export interface Workout { date: string; name: string; steps: (Step | Repeat)[] }

// Watches beep outside the range, so it must be wide enough to run in: ±5 s/km in training, ±4 s/km on race day.
export const PACE_BAND_S = 5
export const RACE_BAND_S = 4
export const STRIDE = { onS: 20, offS: 70, kmEach: 0.3 }
const HILL = { onS: 45, offS: 90, kmEach: 0.35, warmKm: 2 }

const pace = (s: number, band = PACE_BAND_S): Target => ({ kind: 'pace', fastS: s - band, slowS: s + band })
const meters = (km: number) => Math.round(km * 1000)
const easyHr = (): Target => ({ kind: 'hr', min: hrZones()[0].min, max: easyHrCap() })
const step = (name: string, km: number, target: Target, intensity: Intensity): Step => ({ kind: 'step', name, meters: meters(km), target, intensity })
const timed = (name: string, seconds: number, intensity: Intensity): Step => ({ kind: 'step', name, seconds, target: { kind: 'open' }, intensity })

// Null for days without a run.
export function workoutOf(session: PlanSession, plan: PlanKind = 'A'): Workout | null {
  const s = fitSession(session)
  const km = s.km ?? 0
  if (s.type === 'rest' || s.paused || km <= 0) return null
  const name = `${s.title} ${fmtKm(km)} km`
  const out = (steps: (Step | Repeat)[]): Workout => ({ date: s.date, name, steps })

  if (s.type === 'race') {
    return out(racePlan(plan, raceOf(s.date)).map((x) => step(x.focus, x.to - x.from, pace(x.paceS, RACE_BAND_S), 'active')))
  }
  const st = sessionStructure(s)
  if (st) {
    const block = step(`Block @ ${st.pace}`, st.repKm, pace(paceToS(st.pace)), st.reps > 1 ? 'interval' : 'active')
    // The last repetition goes straight into the cool-down: the repeat holds reps − 1 pairs.
    const reps: (Step | Repeat)[] = st.reps > 1 && st.recKm > 0
      ? [{ kind: 'repeat', times: st.reps - 1, steps: [block, step('Trab', st.recKm, { kind: 'open' }, 'recovery')] }, block]
      : st.reps > 1 ? [{ kind: 'repeat', times: st.reps, steps: [block] }] : [block]
    return out([
      ...(st.warmKm > 0 ? [step('Einlaufen', st.warmKm, easyHr(), 'warmup')] : []),
      ...reps,
      ...(st.coolKm > 0 ? [step('Auslaufen', st.coolKm, easyHr(), 'cooldown')] : []),
    ])
  }
  const hills = s.notes?.match(/darin (\d+) × (\d+) s [^.]*bergauf/)
  const times = hills ? Number(hills[1]) : stridesCount(s.notes) ?? 0
  const shape = hills ? { ...HILL, onS: Number(hills[2]) } : { ...STRIDE, warmKm: 1 }
  const easyKm = km - times * shape.kmEach
  if (times > 0 && easyKm >= shape.warmKm) {
    const repeat: Repeat = { kind: 'repeat', times, steps: [timed(hills ? 'Bergauf zügig' : 'Steigerung', shape.onS, 'interval'), timed('Locker', shape.offS, 'recovery')] }
    if (!hills) return out([step('Locker', easyKm, easyHr(), 'active'), repeat])
    const warm = Math.max(HILL.warmKm, easyKm / 2)
    return out([step('Einlaufen', warm, easyHr(), 'warmup'), repeat, ...(easyKm - warm > 0.1 ? [step('Auslaufen', easyKm - warm, easyHr(), 'cooldown')] : [])])
  }
  return out([step('Locker', km, easyHr(), 'active')])
}

export const flatSteps = (w: Workout): Step[] => w.steps.flatMap((x) => (x.kind === 'step' ? [x] : Array.from({ length: x.times }, () => x.steps).flat()))

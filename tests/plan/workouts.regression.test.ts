// Fixed case from a property-test counterexample (CI seed -999948661): a fast runner (3:10/km goal) whose half-marathon pace
// equals the threshold pace. The long run's race-pace block (12 km of 100) is capped as a long-run block, not as a threshold session.
import { expect, it } from 'vitest'
import { addDays, format, parseISO } from 'date-fns'
import { listMethodologies } from '@/lib/plan/methodology/load'
import { buildSkeleton } from '@/lib/plan/generator/skeleton'
import { buildDays } from '@/lib/plan/generator/days'
import { trainingPaces, RACE_KM } from '@/lib/plan/generator/paces'
import { buildWorkouts } from '@/lib/plan/generator/workouts'
import { checkWorkouts } from './workouts-check'
const day = (b: string, n: number) => format(addDays(parseISO(b), n), 'yyyy-MM-dd')
it('Longrun-Renntempoblock bei Renntempo = Schwellentempo bleibt unter der Longrun-Grenze', () => {
  const T = listMethodologies().valid.map((m) => m.params)
  const template = T[0], distance = template.distances[0]
  const start = day('2026-01-05', 0), raceDate = day(start, 16 * 7)
  const sk = buildSkeleton({ template, distance, start, raceDate, currentKm: 74 }) as any
  const avail = [2,3,5,7] as any
  const profile: any = { v:1, age:null, weightKg:null, heightCm:null, experience:null, weeklyKm:null, availableDays: avail, longRunDay: avail[0], qualityDays: [], kbDays: [], restDay: 1, maxKmWeekday:null, maxKmWeekend:null, fitnessMethod:null, thresholdPaceS:null, fiveKS:null, savedAt:null }
  const input: any = { template, distance, raceDate, goalS: 190 * RACE_KM[distance], profile, recentRace: null }
  const days = buildDays(sk, { ...input, racePaceS: trainingPaces(input).racePaceS, longest30Km: 12 }) as any
  const w = buildWorkouts(days, sk, input) as any
  expect(w.paces.paces.threshold).toBe(w.paces.paces.half_marathon_pace)
  const s = w.sessions.find((x: any) => x.date === '2026-04-14')
  expect(s.type).toBe('long')
  expect(s.notes).toContain('12 km @ 3:10')
  expect(checkWorkouts(w, days, sk, input)).toEqual([])
})

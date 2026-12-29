// A hundred believable runners for the plan score: five levels, 17 to 78 years, 2 to 7 run days, three distances. Unlike the
// onboarding simulation nobody types nonsense here: weekly km, longest run, pace and goal belong to one person, and the
// true fitness (`vdot`) is known, so the plan's paces can be judged against what the runner can really do.
import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import type { ProfileForm } from '@/lib/onboarding/forms'
import type { RaceKind } from '@/lib/onboarding/race-plan'
import type { Experience, Weekday } from '@/lib/plan/athlete-profile'
import { paceAt, raceTime } from '@/lib/plan/generator/vdot'
import { random, type Person, type Run } from '../../onboarding/simulation/people'

export const LEVELS = ['Neuling', 'Einsteiger', 'Hobby', 'Ambitioniert', 'Leistung'] as const
export type Level = (typeof LEVELS)[number]
export type Knows = 'nichts' | 'Rennzeit' | 'Läufe' | 'Läufe + Rennen'          // what runmate learns about the pace
export type Goal = 'ohne' | 'realistisch' | 'ehrgeizig' | 'unrealistisch'
export interface Runner { id: number; level: Level; age: number; vdot: number; weekKm: number; longestKm: number; days: Weekday[]; kind: RaceKind; weeks: number; knows: Knows; goal: Goal; person: Person }

const SPEC: Record<Level, { km: [number, number]; vdot: [number, number]; days: number[]; kinds: RaceKind[]; weeks: number[]; exp: Experience[] }> = {
  Neuling: { km: [5, 14], vdot: [23, 34], days: [2, 3, 3, 3, 4], kinds: ['10k', '10k', '10k', 'half', 'half'], weeks: [10, 14, 18, 24], exp: ['novice'] },
  Einsteiger: { km: [15, 26], vdot: [28, 40], days: [3, 3, 3, 4, 4], kinds: ['10k', 'half', 'half', 'half', 'marathon'], weeks: [10, 12, 16, 20, 26], exp: ['novice', 'intermediate'] },
  Hobby: { km: [27, 45], vdot: [33, 48], days: [3, 4, 4, 5, 5], kinds: ['10k', 'half', 'half', 'marathon', 'marathon'], weeks: [8, 12, 14, 18, 24], exp: ['intermediate'] },
  Ambitioniert: { km: [46, 75], vdot: [42, 58], days: [4, 5, 5, 6, 6], kinds: ['10k', 'half', 'marathon', 'marathon', 'half'], weeks: [8, 12, 16, 18, 24], exp: ['advanced', 'intermediate'] },
  Leistung: { km: [76, 135], vdot: [54, 70], days: [6, 6, 7, 7, 6], kinds: ['10k', 'half', 'marathon', 'marathon', 'half'], weeks: [10, 12, 14, 18, 20], exp: ['elite', 'advanced'] },
}
const AGES = [17, 21, 25, 29, 33, 36, 40, 44, 48, 52, 55, 58, 61, 64, 67, 70, 72, 75, 78, 31]
const DAYS: Record<number, Weekday[][]> = {
  2: [[3, 7], [2, 6]], 3: [[2, 4, 7], [1, 3, 6], [3, 5, 7]], 4: [[2, 4, 6, 7], [1, 3, 5, 7], [2, 3, 5, 7]], 5: [[1, 2, 4, 6, 7], [2, 3, 5, 6, 7], [1, 3, 4, 6, 7]],
  6: [[1, 2, 3, 4, 6, 7], [2, 3, 4, 5, 6, 7]], 7: [[1, 2, 3, 4, 5, 6, 7]],
}
export const KM: Record<RaceKind, number> = { '10k': 10, half: 21.0975, marathon: 42.195 }
const two = (n: number) => String(n).padStart(2, '0')
const hms = (s: number) => `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`
const mmss = (s: number) => (s >= 3600 ? hms(s) : `${Math.floor(s / 60)}:${two(s % 60)}`)
const day = (d: string, n: number) => format(addDays(parseISO(d), n), 'yyyy-MM-dd')

export function runner(id: number, seed: number): Runner {
  const r = random(seed * 7919 + id)
  const i = id - 1, level = LEVELS[i % 5], s = SPEC[level], row = Math.floor(i / 5)
  const age = AGES[(row * 7 + (i % 5) * 4) % 20]
  // Older runners are slower at the same training; 1 % a year from 40.
  const vdot = Math.max(22, Math.round((s.vdot[0] + (s.vdot[1] - s.vdot[0]) * r.next()) * (1 - Math.max(0, age - 40) * 0.0085) * 10) / 10)
  const weekKm = r.int(...s.km)
  const n = s.days[(row * 2 + Math.floor(row / 5)) % 5], days = r.pick(DAYS[n]), longRunDay = days.includes(7) ? 7 : days[days.length - 1]
  const longestKm = Math.max(2, Math.ceil((weekKm / n) * 2.2) / 2, Math.round(weekKm * (n <= 3 ? r.pick([0.4, 0.45, 0.5]) : n <= 5 ? r.pick([0.3, 0.35, 0.4]) : r.pick([0.22, 0.26, 0.3])) * 2) / 2)
  const kind = s.kinds[(row + (i % 5)) % 5], weeks = s.weeks[(row * 3 + i) % s.weeks.length]
  const knows = (['nichts', 'Rennzeit', 'Läufe', 'Läufe + Rennen'] as const)[(row + (i % 5) * 3) % 4]
  const goal = (['ohne', 'realistisch', 'ohne', 'ehrgeizig', 'realistisch', 'ohne', 'unrealistisch'] as const)[(row * 3 + (i % 5) * 2 + Math.floor(row / 7)) % 7]
  const today = day('2027-01-05', r.int(0, 330)), monday = format(startOfWeek(parseISO(today), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const time = raceTime(vdot, KM[kind] * 1000) * { ohne: 1, realistisch: 0.985, ehrgeizig: 0.94, unrealistisch: 0.85 }[goal]
  const best = Math.round(raceTime(vdot, 10000) * 1.01)
  const easyS = Math.round(paceAt(vdot, 0.66))

  const runs: Run[] = []
  if (knows.startsWith('Läufe')) for (let w = 1; w <= 12; w++) {
    const week = weekKm * (w % 4 === 0 ? 0.8 : 1) * (1 - Math.max(0, w - 4) * 0.012) * (r.int(94, 106) / 100)
    const long = Math.min(longestKm, week * 0.6), rest = days.filter((d) => d !== longRunDay)
    for (const d of days) {
      const date = day(monday, -7 * w + d - 1), km = d === longRunDay ? long : (week - long) / rest.length
      runs.push({ date, km: Math.round(km * 10) / 10, paceS: Math.round(easyS * (r.int(96, 105) / 100)), race: false })
    }
  }
  if (knows === 'Läufe + Rennen') {
    const date = day(monday, -7 * 3 + longRunDay - 1), at = runs.findIndex((x) => x.date === date)
    runs[at] = { date, km: 10, paceS: Math.round(best / 10), race: true }
  }
  const form: ProfileForm = {
    hrMax: r.chance(0.4) ? String(Math.round(208 - 0.7 * age + r.int(-6, 6))) : '', hrMaxUnknown: true, age: String(age), hrRest: '', hrRestUnknown: true,
    raceDistance: knows === 'Rennzeit' ? '10k' : '', raceTime: knows === 'Rennzeit' ? mmss(best) : '', keepRace: false, weight: '', timezone: 'Europe/Berlin',
    weeklyKm: String(weekKm), longest: String(longestKm), experience: r.pick(s.exp), runDays: days, longRunDay: longRunDay as Weekday,
  }
  if (form.hrMax) form.hrMaxUnknown = false
  const person: Person = {
    now: new Date(`${today}T09:00:00Z`), form, runs, wants: 'race', weekKm, easyS, discards: false,
    race: { name: `Lauf ${id}`, date: day(monday, 7 * (weeks + 1) - 1), kind, goalTime: goal === 'ohne' ? '' : kind === '10k' ? mmss(Math.round(time)) : hms(Math.round(time / 60) * 60), otherMethod: row % 2 === 1 },
  }
  return { id, level, age, vdot, weekKm, longestKm, days, kind, weeks, knows, goal, person }
}

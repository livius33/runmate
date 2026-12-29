// The onboarding's profile step (Phase 5) → the two stored profiles: the HR model / time zone (lib/profile.ts, table
// user_profile) and the training profile the generator reads (lib/plan/athlete-profile.ts, settings 'athlete_profile').
// Pure. HFmax "weiß ich nicht" or left empty: estimated from the age (research paces.md §2.2), never the example value
// in silence; for the resting HR: left empty, so the example default applies and is marked as such.
import { HRMAX_AGE, estimateHrMax, validateProfile, type UserProfile } from '@/lib/profile'
import { parseTimeFor } from '@/lib/season/goals'
import { RANGES, THRESHOLD_FROM_RACE_S, validProfile, type AthleteProfile, type Experience, type Weekday } from '@/lib/plan/athlete-profile'

export const RACE_DISTANCES = { '5k': 5, '10k': 10, half: 21.0975, marathon: 42.195 } as const
export type RaceDistance = keyof typeof RACE_DISTANCES
export const RACE_LABEL: Record<RaceDistance, string> = { '5k': '5 km', '10k': '10 km', half: 'Halbmarathon', marathon: 'Marathon' }

const CLOCK = /^(?:\d{1,2}:)?\d{1,3}:[0-5]\d$/

export interface ProfileInput {
  hrMax: number | null
  hrMaxUnknown: boolean          // "weiß ich nicht" → estimate from the age
  age: number | null
  hrRest: number | null          // null = "weiß ich nicht" (example default, marked)
  race?: { distance: RaceDistance; time: string } | null  // best or recent race; missing = keep the stored one, null = none
  weightKg: number | null
  timezone: string | null        // the browser's, editable
  weeklyKm: number | null
  longestRunKm?: number | null   // longest run of the last 4 weeks; stands in while no run is known (long-run.md 2.3)
  experience: Experience | null
  runDays: Weekday[]
  longRunDay: Weekday | null
}

// HFmax from age (Tanaka, Monahan & Seals 2001: 208 − 0,7 × Alter); individual values scatter by about ±10 bpm.
// (the formula itself lives in lib/profile.ts, which resolves the estimate for every reader)
export { HRMAX_AGE, estimateHrMax }
export const HRMAX_ESTIMATE_NOTE = 'HFmax geschätzt aus dem Alter (208 − 0,7 × Alter), ±10 Schläge. Ein eigener Wert aus einem Feldtest oder einem harten Rennen ist besser – trag ihn in den Einstellungen ein, sobald du ihn kennst.'

const hms = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

// The generator needs a long run and an easy run a week (lib/plan/generator/days.ts); said here, not three steps later.
export const MIN_RUN_DAYS = 2
export const RUN_DAYS_HINT = 'Bitte mindestens zwei Lauftage wählen: ein Plan braucht einen Longrun und einen lockeren Lauf.'

export const TWO_DAYS_NOTE = 'Mit zwei Lauftagen plant runmate 10 km oder die Grundlage ohne Ziel. Für Halbmarathon und Marathon brauchst du mindestens drei.'

// The long-run day: the one picked while it is a run day, else Sunday or the last run day. The form shows this day too.
export const longDayOf = (runDays: Weekday[], picked: Weekday | null): Weekday =>
  picked && runDays.includes(picked) ? picked : runDays.includes(7) ? 7 : runDays[runDays.length - 1] ?? 7

export type BuiltProfile = { ok: true; user: UserProfile; athlete: AthleteProfile; notes: string[] } | { ok: false; error: string }

export function buildProfiles(i: ProfileInput, existing: AthleteProfile | null = null): BuiltProfile {
  const notes: string[] = []
  if (i.age != null && (!Number.isFinite(i.age) || i.age < RANGES.age[0] || i.age > RANGES.age[1])) return { ok: false, error: 'Alter: bitte 10–100.' }
  let hrMax = i.hrMaxUnknown ? null : i.hrMax
  let storedHrMax = hrMax        // an estimate is NOT stored: the age lives in the training profile and the estimate follows it
  if (hrMax == null) {
    if (i.age == null || i.age < HRMAX_AGE[0] || i.age > HRMAX_AGE[1]) {
      return { ok: false, error: i.hrMaxUnknown ? `Für die Schätzung der HFmax brauchen wir dein Alter (${HRMAX_AGE[0]}–${HRMAX_AGE[1]}).`
        : `HFmax fehlt: trag sie ein – oder dein Alter (${HRMAX_AGE[0]}–${HRMAX_AGE[1]}), dann schätzen wir sie.` }
    }
    hrMax = estimateHrMax(i.age)
    storedHrMax = null
    notes.push(HRMAX_ESTIMATE_NOTE)
  }
  const longest = i.longestRunKm === undefined ? existing?.longestRunKm ?? null : i.longestRunKm
  if (longest != null) {
    const [lo, hi] = RANGES.longestRunKm
    if (!Number.isFinite(longest) || longest < lo || longest > hi) return { ok: false, error: `Längster Lauf: bitte ${lo}–${hi} km oder leer lassen.` }
    if (i.weeklyKm != null && longest > i.weeklyKm) return { ok: false, error: 'Längster Lauf: nicht länger als deine Kilometer pro Woche.' }
  }

  // Best or recent race: the marathon is the profile's PB; any race sets the threshold pace (or the 5 km time).
  let pbTime: string | null = null, pbRace: string | null = null
  let fitness: Pick<AthleteProfile, 'fitnessMethod' | 'thresholdPaceS' | 'fiveKS'> = i.race === undefined && existing
    ? { fitnessMethod: existing.fitnessMethod, thresholdPaceS: existing.thresholdPaceS, fiveKS: existing.fiveKS } : { fitnessMethod: null, thresholdPaceS: null, fiveKS: null }
  if (i.race) {
    const km = RACE_DISTANCES[i.race.distance]
    const s = km ? parseTimeFor(i.race.time, km) : null
    if (!km || (s == null && !CLOCK.test(i.race.time.trim()))) return { ok: false, error: 'Rennzeit: bitte als h:mm:ss oder mm:ss eintragen, oder bei der Distanz „keins“ wählen.' }
    if (s == null) return { ok: false, error: `Rennzeit: ${i.race.time.trim()} für ${RACE_LABEL[i.race.distance]} ergibt ein Tempo, das nicht stimmen kann. Prüfe die Distanz und die Zeit (h:mm:ss oder mm:ss).` }
    if (i.race.distance === 'marathon') { pbTime = hms(s); pbRace = 'Marathon' }
    fitness = i.race.distance === '5k'
      ? { fitnessMethod: 'fiveK', thresholdPaceS: null, fiveKS: s }
      : { fitnessMethod: 'threshold', thresholdPaceS: Math.round(s / km + THRESHOLD_FROM_RACE_S(km)), fiveKS: null }
  }

  const user = validateProfile({ hrMax: storedHrMax, hrRest: i.hrRest, pbTime, pbRace, weightKg: i.weightKg, timezone: i.timezone, locale: 'de' }, i.age)
  if (!user.ok) return user

  const runDays = [...new Set(i.runDays)].filter((d) => d >= 1 && d <= 7).sort() as Weekday[]
  if (runDays.length < MIN_RUN_DAYS) return { ok: false, error: RUN_DAYS_HINT }
  const longRunDay = longDayOf(runDays, i.longRunDay)
  // Quality days: never the long-run day or the day after it, not next to each other (lib/plan/generator/days.ts
  // keeps its own checks; this only seeds the profile like the Plan-Werkstatt's onboarding).
  const afterLong = ((longRunDay % 7) + 1) as Weekday
  const qualityDays: Weekday[] = []
  for (const d of runDays) {
    if (d === longRunDay || d === afterLong || qualityDays.some((q) => Math.abs(q - d) < 2)) continue
    if (qualityDays.length < 2) qualityDays.push(d)
  }
  const athlete: AthleteProfile = {
    v: 1, age: i.age, weightKg: i.weightKg, heightCm: existing?.heightCm ?? null, experience: i.experience,
    weeklyKm: i.weeklyKm, longestRunKm: longest, availableDays: runDays, longRunDay, qualityDays, kbDays: existing?.kbDays ?? [],
    restDay: ([1, 2, 3, 4, 5, 6, 7] as Weekday[]).find((d) => !runDays.includes(d) && d !== afterLong) ?? null,
    maxKmWeekday: existing?.maxKmWeekday ?? null, maxKmWeekend: existing?.maxKmWeekend ?? null,
    ...fitness, savedAt: null,
  }
  if (!validProfile(athlete)) return { ok: false, error: 'Wochenkilometer: bitte 0–300.' }
  return { ok: true, user: user.profile, athlete, notes }
}

// What the onboarding's two forms send for what was typed (app/onboarding/page.tsx). Kept apart from the page so that the
// simulation of a thousand runners (tests/onboarding/simulation/) goes through exactly this code. Pure.
import type { DraftFix, DraftOverrides, DraftResult } from '@/lib/plan/generator/draft'
import type { Experience, Weekday } from '@/lib/plan/athlete-profile'
import { DISTANCE_KM, parseTimeFor } from '@/lib/season/goals'
import type { ProfileInput, RaceDistance } from './profile'
import type { Problem, RaceKind } from './race-plan'

export type Typed<T> = { ok: true; value: T } | { ok: false; error: string }

// A number as people type it: comma or point, with or without its unit ("44 km"). Anything else is said, never dropped:
// Number('44 km') is NaN, NaN is null in JSON, and the answer was gone without a word.
const NUMBER = /^(-?\d+(?:[.,]\d+)?)\s*(?:km|kg|bpm|jahre?|schläge)?\.?$/i
class NotANumber extends Error {}
function num(text: string, label: string, example: string): number | null {
  if (!text.trim()) return null
  const m = NUMBER.exec(text.trim())
  if (!m) throw new NotANumber(`${label}: „${text.trim()}“ ist keine Zahl. Bitte so eintragen: ${example}.`)
  return Number(m[1].replace(',', '.'))
}
function typed<T>(read: () => T): Typed<T> {
  try { return { ok: true, value: read() } } catch (e) {
    if (e instanceof NotANumber) return { ok: false, error: e.message }
    throw e
  }
}

// The profile form as text. `keepRace`: a race stored earlier and not touched here stays.
export interface ProfileForm {
  hrMax: string; hrMaxUnknown: boolean; age: string; hrRest: string; hrRestUnknown: boolean
  raceDistance: RaceDistance | ''; raceTime: string; keepRace: boolean
  weight: string; timezone: string; weeklyKm: string; longest: string; experience: Experience | ''
  runDays: Weekday[]; longRunDay: Weekday
}
export function profileInput(f: ProfileForm): Typed<ProfileInput> {
  return typed(() => ({
    hrMax: f.hrMaxUnknown ? null : num(f.hrMax, 'HFmax', '188'), hrMaxUnknown: f.hrMaxUnknown, age: num(f.age, 'Alter', '34'),
    hrRest: f.hrRestUnknown ? null : num(f.hrRest, 'Ruhepuls', '52'),
    race: f.raceDistance ? { distance: f.raceDistance, time: f.raceTime } : f.keepRace ? undefined : null,
    weightKg: num(f.weight, 'Gewicht', '72'), timezone: f.timezone.trim() || null, weeklyKm: num(f.weeklyKm, 'Kilometer pro Woche', '35'),
    longestRunKm: num(f.longest, 'Längster Lauf', '12'), experience: f.experience || null, runDays: f.runDays, longRunDay: f.longRunDay,
  }))
}

// Goal time in seconds; empty = null, runmate estimates it. '1:55' for a half is h:mm, '52:30' for 10 km is mm:ss.
export function goalTimeS(text: string, kind: RaceKind): Typed<number | null> {
  if (!text.trim()) return { ok: true, value: null }
  const s = parseTimeFor(text, DISTANCE_KM[kind]!)
  return s == null ? { ok: false, error: `Zielzeit: „${text.trim()}“ passt nicht zur Distanz. Bitte so eintragen: ${kind === '10k' ? '52:30' : kind === 'half' ? '1:55:00' : '4:10:00'}, oder leer lassen.` } : { ok: true, value: s }
}

export function kmOverrides(currentKm: string, longestKm: string): Typed<DraftOverrides> {
  return typed(() => {
    const week = num(currentKm, 'Kilometer pro Woche', '35'), long = num(longestKm, 'Längster Lauf', '12')
    return { ...(week != null ? { currentKm: week } : {}), ...(long != null ? { longest30Km: long } : {}) }
  })
}

// A refused plan as the page shows it: the reason and a button for each way out; starting without a goal is always one.
export function refusal(r: DraftResult | undefined): Problem | null {
  if (!r || r.ok) return null
  return { text: r.error, fixes: r.fixes ?? [...new Set<DraftFix>([...(r.fix ? [r.fix] : []), 'base'])] }
}

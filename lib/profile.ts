// The runner's own numbers (Phase 2): one `user_profile` row per user. Zones, race HR caps, TRIMP, the athlete facts
// and "today" derive from it (lib/analytics/hr.ts, lib/athlete.ts, lib/dates.ts read it through lib/scope.ts).
// Pure: no database here (lib/profile-store.ts loads and saves it).
//
// A missing profile or field falls back to DEFAULT_PROFILE, and `defaults` lists which fields did, so the UI can mark
// them ("Beispielwert") instead of presenting them as the runner's own.

import type { HrMaxObservation } from '@/lib/analytics/hrmax-observed'

export const ZONE_MODELS = ['hrmax', 'lthr'] as const
export type ZoneModel = (typeof ZONE_MODELS)[number]

// The 'lthr' model (Friel's shares) has no note in methodologies/research/ yet ("research before generator rules"):
// the form hides it, validateProfile rejects it and a stored 'lthr' resolves to 'hrmax' until this is true.
export const LTHR_ZONES_ENABLED = false

// As stored: every field may be empty (null = use the default).
export interface UserProfile {
  hrMax: number | null
  hrRest: number | null
  lthr: number | null            // lactate-threshold HR; only used with zoneModel 'lthr'
  zoneModel: ZoneModel | null
  pbTime: string | null          // marathon PB 'h:mm' or 'h:mm:ss'
  pbRace: string | null
  pbHr: number | null            // average HR of that race; missing = 84 % HFmax (research paces.md §2.1)
  vo2max: number | null
  weightKg: number | null        // carb-loading amounts
  easyPace: string | null        // 'm:ss' per km
  timezone: string | null        // IANA, e.g. 'Europe/Berlin'
  locale: string | null          // 'de' (the only UI language so far)
}

export type ProfileField = keyof UserProfile

// Health data (Art. 9; consent on hosted instances, 12-04): heart rates, VO2max and weight. Time zone, language, paces
// and PB times are not.
export const HEALTH_PROFILE_FIELDS = ['hrMax', 'hrRest', 'lthr', 'pbHr', 'vo2max', 'weightKg'] as const satisfies readonly ProfileField[]

// Every field filled (LTHR stays optional: the 'lthr' model falls back to 'hrmax' without it).
export type FilledProfile = { [K in Exclude<ProfileField, 'lthr'>]: NonNullable<UserProfile[K]> } & { lthr: number | null }

export interface ResolvedProfile extends FilledProfile {
  zoneModelUsed: ZoneModel       // what the zones are actually derived from
  defaults: ProfileField[]       // fields that are example defaults, not the runner's own
  // Where hrMax comes from: the runner's own value, the Tanaka estimate from the age (individual error about ±10 bpm),
  // or the example default (no HFmax and no age). Only 'own' is a measured/entered value.
  // 'runs': the observed maximum of the runner's own runs (lib/analytics/hrmax-observed.ts) is higher than the age estimate.
  hrMaxSource: 'own' | 'runs' | 'age' | 'default'
  // What the runs show, whether or not it determines the value (a lower bound of the true HFmax); null = too little data.
  hrMaxObservation: HrMaxObservation | null
}

// The HFmax without an own value: max(age estimate, observation) > example default (ties go to the age).
export function fallbackHrMax(age: number | null | undefined, obs: HrMaxObservation | null | undefined): { hrMax: number; source: 'runs' | 'age' | 'default' } {
  const est = validAgeForHrMax(age) ? estimateHrMax(age) : null
  if (obs && (est == null || obs.value > est)) return { hrMax: obs.value, source: 'runs' }
  if (est != null) return { hrMax: est, source: 'age' }
  return { hrMax: DEFAULT_PROFILE.hrMax, source: 'default' }
}

// HFmax from age (Tanaka, Monahan & Seals 2001: 208 − 0.7 × age sex-neutral; research hr-model.md §2). Individual
// values scatter by about ±10 bpm, so an estimate is always shown as one.
export const HRMAX_AGE = [14, 90] as const
export const estimateHrMax = (age: number) => Math.round(208 - 0.7 * age)
export const validAgeForHrMax = (age: number | null | undefined): age is number =>
  age != null && Number.isFinite(age) && age >= HRMAX_AGE[0] && age <= HRMAX_AGE[1]

export const DEFAULT_TIME_ZONE = 'Europe/Berlin'

// EXAMPLE DEFAULTS — a neutral sample runner, not anyone's measured values (the values the app shipped with).
export const DEFAULT_PROFILE: Readonly<FilledProfile> = {
  hrMax: 190, hrRest: 60, lthr: null, zoneModel: 'hrmax',
  pbTime: '3:30', pbRace: 'Beispiel-Marathon', pbHr: Math.round(190 * 0.84),
  vo2max: 50, weightKg: 70, easyPace: '6:00',
  timezone: DEFAULT_TIME_ZONE, locale: 'de',
}

const FIELDS: ProfileField[] = ['hrMax', 'hrRest', 'lthr', 'zoneModel', 'pbTime', 'pbRace', 'pbHr', 'vo2max', 'weightKg', 'easyPace', 'timezone', 'locale']

const resolved = new WeakMap<object, Map<string, ResolvedProfile>>()

// Stored (possibly partial) profile → every field filled; same input object (and age) → same result object (cheap to
// call often). `age` (from the training profile) only matters while the runner has set no HFmax of their own: a stored
// hrMax always wins, so a saved 190 stays 190.
export function resolveProfile(p: Partial<UserProfile> | null | undefined, age: number | null = null, observed: HrMaxObservation | null = null): ResolvedProfile {
  const key = p ?? NONE
  const ageKey = validAgeForHrMax(age) ? age : null
  const cacheKey = `${ageKey ?? ''}|${observed ? `${observed.value}@${observed.date}#${observed.runs}` : ''}`
  const hit = resolved.get(key)?.get(cacheKey)
  if (hit) return hit
  const own = (f: ProfileField) => p != null && p[f] != null
  const defaults = FIELDS.filter((f) => !own(f) && f !== 'lthr')
  const fb = fallbackHrMax(ageKey, observed)
  const hrMaxSource: ResolvedProfile['hrMaxSource'] = p?.hrMax != null ? 'own' : fb.source
  const hrMax = p?.hrMax ?? fb.hrMax
  const lthr = p?.lthr ?? null
  const zoneModel = p?.zoneModel ?? DEFAULT_PROFILE.zoneModel
  const out: ResolvedProfile = {
    hrMax,
    hrRest: p?.hrRest ?? DEFAULT_PROFILE.hrRest,
    lthr,
    zoneModel,
    zoneModelUsed: LTHR_ZONES_ENABLED && zoneModel === 'lthr' && lthr != null ? 'lthr' : 'hrmax',
    pbTime: p?.pbTime ?? DEFAULT_PROFILE.pbTime,
    pbRace: p?.pbRace ?? DEFAULT_PROFILE.pbRace,
    pbHr: p?.pbHr ?? Math.round(hrMax * 0.84),
    vo2max: p?.vo2max ?? DEFAULT_PROFILE.vo2max,
    weightKg: p?.weightKg ?? DEFAULT_PROFILE.weightKg,
    easyPace: p?.easyPace ?? DEFAULT_PROFILE.easyPace,
    timezone: p?.timezone && validTimeZone(p.timezone) ? p.timezone : DEFAULT_PROFILE.timezone,
    locale: p?.locale ?? DEFAULT_PROFILE.locale,
    defaults, hrMaxSource, hrMaxObservation: observed,
  }
  const byAge = resolved.get(key) ?? new Map<string, ResolvedProfile>()
  byAge.set(cacheKey, out)
  resolved.set(key, byAge)
  return out
}
const NONE = {}
export const DEFAULT_RESOLVED = resolveProfile(null)

export function validTimeZone(tz: string) {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true } catch { return false }
}

const PACE = /^\d{1,2}:[0-5]\d$/
const CLOCK = /^\d{1,2}:[0-5]\d(:[0-5]\d)?$/

// Form input → a profile to store, or a German error. Empty fields are stored as null (= default).
export function validateProfile(raw: unknown, age: number | null = null, observed: HrMaxObservation | null = null): { ok: true; profile: UserProfile } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Profil fehlt.' }
  const r = raw as Record<string, unknown>
  // `whole`: heart rates are stored in integer columns.
  const num = (k: string, lo: number, hi: number, label: string, whole = false): number | null | string => {
    const v = r[k]
    if (v == null || v === '') return null
    const n = Number(v)
    return Number.isFinite(n) && n >= lo && n <= hi ? (whole ? Math.round(n) : Math.round(n * 10) / 10) : `${label}: bitte ${lo}–${hi} oder leer lassen.`
  }
  const str = (k: string, re: RegExp | null, label: string, max = 60): string | null | { error: string } => {
    const v = r[k]
    if (v == null || v === '') return null
    if (typeof v !== 'string' || v.length > max || (re && !re.test(v.trim()))) return { error: `${label}: Format prüfen.` }
    return v.trim()
  }
  const hrMax = num('hrMax', 120, 230, 'HFmax', true), hrRest = num('hrRest', 30, 110, 'Ruhepuls', true), lthr = num('lthr', 100, 220, 'LTHR', true)
  const pbHr = num('pbHr', 100, 230, 'Puls der Bestzeit', true), vo2max = num('vo2max', 20, 90, 'VO2max'), weightKg = num('weightKg', 30, 200, 'Gewicht')
  for (const v of [hrMax, hrRest, lthr, pbHr, vo2max, weightKg]) if (typeof v === 'string') return { ok: false, error: v }
  const pbTime = str('pbTime', CLOCK, 'Bestzeit'), pbRace = str('pbRace', null, 'Rennen'), easyPace = str('easyPace', PACE, 'Lockeres Tempo')
  const timezone = str('timezone', null, 'Zeitzone', 64), locale = str('locale', /^[a-z]{2}(-[A-Z]{2})?$/, 'Sprache', 10)
  for (const v of [pbTime, pbRace, easyPace, timezone, locale]) if (v && typeof v === 'object') return { ok: false, error: v.error }
  if (timezone && !validTimeZone(timezone as string)) return { ok: false, error: 'Zeitzone unbekannt (z. B. Europe/Berlin).' }
  const zoneModel = r.zoneModel == null || r.zoneModel === '' ? 'hrmax' : r.zoneModel
  if (!ZONE_MODELS.includes(zoneModel as ZoneModel)) return { ok: false, error: 'Zonenmodell unbekannt.' }
  if (zoneModel === 'lthr' && !LTHR_ZONES_ENABLED) return { ok: false, error: 'Das LTHR-Zonenmodell ist noch nicht verfügbar.' }
  if (zoneModel === 'lthr' && lthr == null) return { ok: false, error: 'Das LTHR-Modell braucht eine LTHR.' }
  // The effective HFmax: own value, else max(age estimate, runs), else the example default (same order as resolveProfile).
  const max = (hrMax as number | null) ?? fallbackHrMax(age, observed).hrMax, rest = (hrRest as number | null) ?? DEFAULT_PROFILE.hrRest
  if (rest >= max - 40) return { ok: false, error: 'Ruhepuls und HFmax passen nicht zusammen.' }
  if (lthr != null && (lthr as number) >= max) return { ok: false, error: 'Die LTHR muss unter der HFmax liegen.' }
  return {
    ok: true,
    profile: {
      hrMax: hrMax as number | null, hrRest: hrRest as number | null,
      lthr: lthr as number | null, zoneModel: r.zoneModel == null || r.zoneModel === '' ? null : zoneModel as ZoneModel,
      pbTime: pbTime as string | null, pbRace: pbRace as string | null, pbHr: pbHr as number | null,
      vo2max: vo2max as number | null, weightKg: weightKg as number | null, easyPace: easyPace as string | null,
      timezone: timezone as string | null, locale: locale as string | null,
    },
  }
}

// Where the effective HFmax comes from, in words the UI shows next to zones and race HR (German).
export const HRMAX_TEST_NOTE = 'Den besten Wert liefert ein harter Test oder ein Rennen.'
const deDate = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
export function describeHrMax(r: Pick<ResolvedProfile, 'hrMax' | 'hrMaxSource' | 'hrMaxObservation'>): { source: string; estimated: boolean; note: string | null } {
  switch (r.hrMaxSource) {
    case 'own': return { source: 'eigener Wert', estimated: false, note: null }
    case 'runs': return {
      source: `aus deinen Läufen (höchster glaubwürdiger Wert der letzten 24 Monate, Lauf vom ${deDate(r.hrMaxObservation!.date)})`,
      estimated: true, note: `Das ist eine Untergrenze: deine echte HFmax ist mindestens so hoch. ${HRMAX_TEST_NOTE}`,
    }
    case 'age': return { source: 'geschätzt aus dem Alter (±10 Schläge)', estimated: true, note: HRMAX_TEST_NOTE }
    default: return { source: `Beispielwert ${r.hrMax} – bitte eintragen`, estimated: true, note: HRMAX_TEST_NOTE }
  }
}

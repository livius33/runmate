// Polar AccessLink JSON → runmate's normalised shapes. Pure; parsed defensively (every field may be missing).
// Shapes from the AccessLink v3 docs: exercise (GET /v3/exercises), sleep (GET /v3/users/sleep/{date}) and Nightly
// Recharge (GET /v3/users/nightly-recharge/{date}).
import type { ActivitySummary, WellnessNight } from '@/lib/sources/types'

export interface PolarExercise {
  id?: unknown
  start_time?: unknown              // local wall-clock time, 'YYYY-MM-DDTHH:MM:SS(.sss)'
  start_time_utc_offset?: unknown   // minutes
  duration?: unknown                // ISO 8601 duration, e.g. 'PT1H2M3.5S'
  calories?: unknown
  distance?: unknown                // metres
  heart_rate?: { average?: unknown; maximum?: unknown } | null
  sport?: unknown                   // 'RUNNING', 'CYCLING', 'OTHER', …
  detailed_sport_info?: unknown     // 'TRAIL_RUNNING', 'TREADMILL_RUNNING', 'ROAD_BIKING', …
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)
const int = (v: unknown): number | null => { const n = num(v); return n == null ? null : Math.round(n) }

// 'PT2H44M3.5S' → 9843.5; null when it is not an ISO duration.
export function isoDurationS(v: unknown): number | null {
  if (typeof v !== 'string') return null
  const m = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(v)
  if (!m || v === 'P' || v.endsWith('T')) return null
  const [d, h, min, s] = m.slice(1).map((x) => (x ? Number(x) : 0))
  return d * 86400 + h * 3600 + min * 60 + s
}

// Polar sport names → Garmin-style keys (lib/sources/sports.ts). The detailed name wins over the general one.
export function polarSport(sport: unknown, detailed: unknown): string {
  const d = typeof detailed === 'string' ? detailed.toUpperCase() : ''
  const s = typeof sport === 'string' ? sport.toUpperCase() : ''
  const k = d || s
  if (/TREADMILL|INDOOR_RUNNING/.test(k)) return 'treadmill_running'
  if (/TRAIL_RUNNING|CROSS_COUNTRY_RUNNING/.test(k)) return 'trail_running'
  if (k === 'TRACK_AND_FIELD_RUNNING') return 'track_running'
  if (k === 'WATER_RUNNING') return 'water_running'
  if (/RUNNING$/.test(k)) return 'running'
  if (k === 'INDOOR_CYCLING') return 'indoor_cycling'
  if (/CYCLING|BIKING/.test(k)) return 'cycling'
  if (k === 'STRENGTH_TRAINING' || k === 'FUNCTIONAL_TRAINING') return 'strength_training'
  if (k === 'CIRCUIT_TRAINING') return 'hiit'
  if (/OPEN_WATER_SWIMMING/.test(k)) return 'open_water_swimming'
  if (/SWIMMING/.test(k)) return 'lap_swimming'
  if (k === 'INDOOR_ROWING') return 'indoor_rowing'
  if (k === 'ROWING') return 'rowing'
  if (d && s && d !== s) return polarSport(s, null)       // unknown detail: try the general sport
  return (k || 'other').toLowerCase().replace(/[^a-z_]/g, '_')
}

const LOCAL = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/

// One exercise → ActivitySummary; null when it has no id or no usable start time.
export function toSummary(e: PolarExercise): ActivitySummary | null {
  const id = typeof e.id === 'string' || typeof e.id === 'number' ? String(e.id).trim() : ''
  const local = typeof e.start_time === 'string' ? LOCAL.exec(e.start_time)?.[1] : undefined
  if (!id || /\s/.test(id) || !local) return null
  const offsetMin = typeof e.start_time_utc_offset === 'number' && Math.abs(e.start_time_utc_offset) <= 14 * 60 ? e.start_time_utc_offset : null
  const startUtc = offsetMin == null ? null : new Date(Date.parse(`${local}Z`) - offsetMin * 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z')
  const duration = isoDurationS(e.duration) ?? 0
  const distance = num(e.distance) ?? 0
  return {
    sourceActivityId: id,
    startUtc,
    startLocal: local,
    sport: polarSport(e.sport, e.detailed_sport_info),
    name: null,
    distanceM: Math.round(distance),
    movingS: Math.round(duration),      // Polar's summary has no moving time; the FIT detail refines the run
    elapsedS: Math.round(duration),
    elevationGainM: null,
    avgSpeedMs: distance > 0 && duration > 0 ? distance / duration : null,
    maxSpeedMs: null,
    avgHr: int(e.heart_rate?.average),
    maxHr: int(e.heart_rate?.maximum),
    avgCadenceSpm: null,
    calories: int(e.calories),
    startLat: null,
    startLng: null,
  }
}

export interface PolarSleep { light_sleep?: unknown; deep_sleep?: unknown; rem_sleep?: unknown; sleep_score?: unknown }
export interface PolarRecharge { heart_rate_avg?: unknown; heart_rate_variability_avg?: unknown }

export const emptyNight = (date: string): WellnessNight =>
  ({ date, sleepS: null, deepS: null, remS: null, sleepScore: null, hrvAvg: null, hrvStatus: null, rhr: null, rhrSource: null })

// The night ending on `date` (Polar dates a night by its morning). Sleep = light + deep + REM (seconds; interruptions
// and unrecognised stages not counted). HRV = Nightly Recharge RMSSD; the night's heart rate = Nightly Recharge's
// average over the first four hours of sleep (higher than a daily minimum, but compared only with the runner's own
// baseline). Polar has no HRV verdict comparable to Garmin's, so hrvStatus stays null and the baseline decides.
export function toNight(date: string, sleep: PolarSleep | null, recharge: PolarRecharge | null): WellnessNight {
  const deep = int(sleep?.deep_sleep), rem = int(sleep?.rem_sleep), light = int(sleep?.light_sleep)
  const total = (light ?? 0) + (deep ?? 0) + (rem ?? 0)
  const sleepS = total > 0 ? total : null
  const rhr = sleepS != null ? int(recharge?.heart_rate_avg) : null
  return {
    date,
    sleepS,
    deepS: sleepS != null ? deep : null,
    remS: sleepS != null ? rem : null,
    sleepScore: sleepS != null ? int(sleep?.sleep_score) : null,
    hrvAvg: sleepS != null ? int(recharge?.heart_rate_variability_avg) : null,
    hrvStatus: null,
    rhr,
    rhrSource: rhr != null ? 'night' : null,
  }
}

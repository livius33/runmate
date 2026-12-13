// intervals.icu JSON → runmate's normalised shapes (Activity and Wellness in https://intervals.icu/api/v1/docs). Pure;
// parsed defensively. Entries that came from Strava are never used: their API hands out empty stubs only.
import type { ActivitySummary, WellnessNight } from '@/lib/sources/types'

export interface IcuActivity {
  id?: unknown; type?: unknown; source?: unknown; name?: unknown; trainer?: unknown
  start_date?: unknown; start_date_local?: unknown
  distance?: unknown; moving_time?: unknown; elapsed_time?: unknown; total_elevation_gain?: unknown
  average_speed?: unknown; max_speed?: unknown; average_heartrate?: unknown; max_heartrate?: unknown
  average_cadence?: unknown; calories?: unknown
}
export const ACTIVITY_FIELDS = ['id', 'type', 'source', 'name', 'trainer', 'start_date', 'start_date_local', 'distance', 'moving_time', 'elapsed_time',
  'total_elevation_gain', 'average_speed', 'max_speed', 'average_heartrate', 'max_heartrate', 'average_cadence', 'calories'] satisfies (keyof IcuActivity)[]

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)
const int = (v: unknown): number | null => { const n = num(v); return n == null ? null : Math.round(n) }

const SPORTS: Record<string, string> = {
  Run: 'running', TrailRun: 'trail_running', VirtualRun: 'virtual_run',
  Ride: 'cycling', GravelRide: 'cycling', MountainBikeRide: 'cycling', EBikeRide: 'cycling', EMountainBikeRide: 'cycling', TrackRide: 'cycling', Cyclocross: 'cycling',
  VirtualRide: 'indoor_cycling', Swim: 'lap_swimming', OpenWaterSwim: 'open_water_swimming',
  WeightTraining: 'strength_training', Crossfit: 'hiit', HighIntensityIntervalTraining: 'hiit',
  Rowing: 'rowing', VirtualRow: 'indoor_rowing', Elliptical: 'elliptical', StairStepper: 'stair_climbing',
}
export function icuSport(type: unknown, trainer: unknown): string {
  if (type === 'Run' && trainer === true) return 'treadmill_running'
  const t = typeof type === 'string' ? type : ''
  return SPORTS[t] ?? (t.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z_]/g, '') || 'other')
}

const LOCAL = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/

export function toSummary(a: IcuActivity): ActivitySummary | null {
  const id = typeof a.id === 'string' || typeof a.id === 'number' ? String(a.id) : ''
  const local = typeof a.start_date_local === 'string' ? LOCAL.exec(a.start_date_local)?.[1] : undefined
  if (!/^i?\d+$/.test(id) || !local || a.source === 'STRAVA' || typeof a.type !== 'string') return null
  const utc = typeof a.start_date === 'string' && /(Z|[+-]\d{2}:?\d{2})$/.test(a.start_date) ? Date.parse(a.start_date) : NaN
  const sport = icuSport(a.type, a.trainer)
  const cadence = num(a.average_cadence)
  const moving = int(a.moving_time) ?? int(a.elapsed_time) ?? 0
  return {
    sourceActivityId: id,
    startUtc: Number.isFinite(utc) ? new Date(utc).toISOString().replace(/\.\d{3}Z$/, 'Z') : null,
    startLocal: local,
    sport,
    name: typeof a.name === 'string' && a.name.trim() ? a.name.trim().slice(0, 200) : null,
    distanceM: Math.round(num(a.distance) ?? 0),
    movingS: moving,
    elapsedS: int(a.elapsed_time) ?? moving,
    elevationGainM: num(a.total_elevation_gain),
    avgSpeedMs: num(a.average_speed),
    maxSpeedMs: num(a.max_speed),
    avgHr: int(a.average_heartrate),
    maxHr: int(a.max_heartrate),
    // FIT counts running cadence per leg; nobody runs at under 130 steps a minute on average and above 65 per leg.
    avgCadenceSpm: cadence == null ? null : /run/.test(sport) && cadence < 130 ? cadence * 2 : cadence,
    calories: int(a.calories),
    startLat: null,
    startLng: null,
  }
}

export interface IcuWellness { sleepSecs?: unknown; sleepScore?: unknown; hrv?: unknown; avgSleepingHR?: unknown; restingHR?: unknown; tempRestingHR?: unknown }

// The record of `date` (intervals.icu dates a night by its morning). `hrv` is RMSSD; SDNN has a field of its own and is
// not comparable. A resting HR marked as temporary is carried over from an earlier day, so it is no measurement.
export function toNight(date: string, w: IcuWellness | null): WellnessNight {
  const sleeping = int(w?.avgSleepingHR), resting = w?.tempRestingHR === true ? null : int(w?.restingHR)
  return {
    date,
    sleepS: int(w?.sleepSecs), deepS: null, remS: null,
    sleepScore: int(w?.sleepScore),
    hrvAvg: int(w?.hrv), hrvStatus: null,
    rhr: sleeping ?? resting,
    rhrSource: sleeping != null ? 'night' : resting != null ? 'day' : null,
  }
}

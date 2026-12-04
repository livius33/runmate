// The runner's heart-rate zones from the Garmin profile: GET /biometric-service/heartRateZones answers with an array,
// one profile per sport ('DEFAULT' = all sports, 'RUNNING' when the runner set running zones apart), each with
// zone1Floor..zone5Floor (lower limits, bpm), trainingMethod ('HR_MAX_BASED' | 'HR_RESERVE' | 'LACTATE_THRESHOLD')
// and maxHeartRateUsed / restingHeartRateUsed / lactateThresholdHeartRateUsed. Parsed defensively: any other shape
// gives null (the sync simply keeps the zones it has). Pure apart from `fetchGarminZones`.
import { MIN_ZONE2_FLOOR, isGarminFactoryZones, type ZoneFloors } from '@/lib/profile'

const API = 'https://connectapi.garmin.com'
export const heartRateZonesUrl = `${API}/biometric-service/heartRateZones`

// factory = Garmin's own 50/60/70/80/90 % scale of maxHr (not set by the runner; see isGarminFactoryZones).
export interface GarminZones { floors: ZoneFloors; sport: string; maxHr: number | null; factory: boolean }

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null)
const bpm = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 30 && v <= 260 ? Math.round(v) : null)

function floorsOf(p: Obj): { floors: ZoneFloors; factory: boolean } | null {
  const f = [p.zone2Floor, p.zone3Floor, p.zone4Floor, p.zone5Floor].map(bpm)
  if (f.some((n) => n == null)) return null
  const floors = f as ZoneFloors
  if (!(floors[0] >= MIN_ZONE2_FLOOR && floors.every((n, i) => i === 0 || n > floors[i - 1]))) return null
  const f1 = bpm(p.zone1Floor)
  return { floors, factory: f1 != null && isGarminFactoryZones([f1, ...floors], bpm(p.maxHeartRateUsed)) }
}

// RUNNING first, else DEFAULT; a profile without usable limits is skipped. A single object (no array) is accepted too.
export function parseHeartRateZones(raw: unknown): GarminZones | null {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : []
  const profiles = list.map(obj).filter((p): p is Obj => p != null)
  for (const sport of ['RUNNING', 'DEFAULT']) {
    for (const p of profiles) {
      if (typeof p.sport !== 'string' || p.sport.toUpperCase() !== sport) continue
      const z = floorsOf(p)
      if (z) return { floors: z.floors, sport, maxHr: bpm(p.maxHeartRateUsed), factory: z.factory }
    }
  }
  return null
}

// One request; null when Garmin answers with something unusable. Rate limit / lost login still throw (SourceError via
// the caller's `get`), everything else is an optional step that must not fail the sync.
export async function fetchGarminZones(get: (url: string) => Promise<unknown>): Promise<GarminZones | null> {
  try {
    return parseHeartRateZones(await get(heartRateZonesUrl))
  } catch (err: any) {
    if (err?.code === 'rate-limited' || err?.code === 'not-connected') throw err
    return null
  }
}

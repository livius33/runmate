// DB side of the runner's profile (lib/profile.ts): one user_profile row per user.
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings, userProfile } from '@/lib/db/schema'
import { mine, own } from '@/lib/db/owned'
import type { HrMaxObservation } from '@/lib/analytics/hrmax-observed'
import { ZONE_MODELS, ZONE_SOURCES, ZONES_OPT_OUT, garminZonesDecision, resolveProfile, type ResolvedProfile, type StoredZones, type UserProfile, type ZoneFloors, type ZoneModel, type StoredZonesSource } from '@/lib/profile'

type Row = typeof userProfile.$inferSelect

const zonesFromRow = (r: Row): StoredZones | null => {
  const floors = [r.zone2Floor, r.zone3Floor, r.zone4Floor, r.zone5Floor]
  const source = ZONE_SOURCES.find((s) => s === r.zonesSource)
  return source && r.zonesAt != null && floors.every((f): f is number => f != null) ? { floors: floors as ZoneFloors, source, at: r.zonesAt } : null
}
const zoneColumns = (z: StoredZones | null) => ({
  zone2Floor: z?.floors[0] ?? null, zone3Floor: z?.floors[1] ?? null, zone4Floor: z?.floors[2] ?? null, zone5Floor: z?.floors[3] ?? null,
  zonesSource: z?.source ?? null, zonesAt: z?.at ?? null,
})

const fromRow = (r: Row): UserProfile => ({
  hrMax: r.hrMax, hrRest: r.hrRest, lthr: r.lthr,
  zoneModel: ZONE_MODELS.includes(r.zoneModel as ZoneModel) ? r.zoneModel as ZoneModel : null,
  pbTime: r.pbTime, pbRace: r.pbRace, pbHr: r.pbHr, vo2max: r.vo2max, weightKg: r.weightKg, easyPace: r.easyPace,
  timezone: r.timezone, locale: r.locale, zones: zonesFromRow(r), zonesOptOut: r.zonesSource === ZONES_OPT_OUT,
})

// Read before the user's scope exists (lib/server/scope.ts runAsUser), hence the explicit id. Null = no profile yet.
export async function loadUserProfile(userId: string): Promise<UserProfile | null> {
  const [row] = await db.select().from(userProfile).where(eq(userProfile.userId, userId)).limit(1)
  return row ? fromRow(row) : null
}

export async function loadOwnProfile(): Promise<UserProfile | null> {
  const [row] = await db.select().from(userProfile).where(own(userProfile)).limit(1)
  return row ? fromRow(row) : null
}

// `p.zones` undefined = leave the stored zone limits alone; null = clear them.
export async function saveUserProfile(p: UserProfile) {
  const { zones, zonesOptOut: _optOut, ...rest } = p
  const set = { ...rest, ...(zones !== undefined ? zoneColumns(zones) : {}), updatedAt: Math.floor(Date.now() / 1000) }
  await db.insert(userProfile).values(mine(set)).onConflictDoUpdate({ target: userProfile.userId, set })
}

// The runner's own limits (or null = back to the computed zones). Only the zone columns change.
export async function saveOwnZones(floors: ZoneFloors | null, nowS = Math.floor(Date.now() / 1000)) {
  const set = { ...zoneColumns(floors ? { floors, source: 'own', at: nowS } : null), updatedAt: nowS }
  await db.insert(userProfile).values(mine(set)).onConflictDoUpdate({ target: userProfile.userId, set })
}

// "Garmin-Zonen nicht verwenden": zones_source 'model', no floors. saveGarminZones respects it like own zones.
export async function saveZonesOptOut(nowS = Math.floor(Date.now() / 1000)) {
  const set = { ...zoneColumns(null), zonesSource: ZONES_OPT_OUT, zonesAt: nowS, updatedAt: nowS }
  await db.insert(userProfile).values(mine(set)).onConflictDoUpdate({ target: userProfile.userId, set })
}

export async function loadZonesSource(): Promise<string | null> {
  const [row] = await db.select({ source: userProfile.zonesSource }).from(userProfile).where(own(userProfile)).limit(1)
  return row?.source ?? null
}

export const GARMIN_MAX_HR_KEY = 'garmin_max_hr'     // number | null: maxHeartRateUsed of the last Garmin zones read

// Zones read from the Garmin profile (garminZonesDecision): stored while the runner has no own zones and has not opted
// out, and only when they are not Garmin's factory scale; earlier factory 'garmin' zones are removed. `zonesAt` moves
// only when the floors changed. Returns the decision taken.
export async function saveGarminZones(floors: ZoneFloors, factory = false, nowS = Math.floor(Date.now() / 1000)): Promise<'save' | 'skip' | 'clear'> {
  const [row] = await db.select().from(userProfile).where(own(userProfile)).limit(1)
  const decision = garminZonesDecision(row?.zonesSource as StoredZonesSource | null | undefined, { factory })
  if (decision === 'clear') {
    const set = { ...zoneColumns(null), updatedAt: nowS }
    await db.update(userProfile).set(set).where(own(userProfile))
  } else if (decision === 'save') {
    const same = row?.zonesSource === 'garmin' && row.zonesAt != null && zonesFromRow(row)?.floors.every((f, i) => f === floors[i])
    if (!same) {
      const set = { ...zoneColumns({ floors, source: 'garmin', at: nowS }), updatedAt: nowS }
      await db.insert(userProfile).values(mine(set)).onConflictDoUpdate({ target: userProfile.userId, set })
    }
  }
  return decision
}

export const HRMAX_OBSERVED_KEY = 'hrmax_observed'      // HrMaxObservation | null (lib/analytics/hrmax-store.ts keeps it)

const parse = (v: string | undefined): unknown => { try { return v == null ? null : JSON.parse(v) } catch { return null } }
const validAge = (v: unknown) => (typeof v === 'number' ? v : null)
function validObservation(v: unknown): HrMaxObservation | null {
  const o = v as Partial<HrMaxObservation> | null
  return o && typeof o.value === 'number' && typeof o.date === 'string' && typeof o.runs === 'number' ? { value: o.value, date: o.date, runs: o.runs } : null
}

// What feeds the HFmax besides the stored profile, in one query: the age from the training profile (settings
// 'athlete_profile') and the observation from the runs (settings 'hrmax_observed'). Explicit user id for the same
// reason as loadUserProfile; null = none or unreadable.
export async function loadHrMaxInputs(userId: string): Promise<{ age: number | null; observed: HrMaxObservation | null }> {
  const rows = await db.select({ key: settings.key, value: settings.value }).from(settings)
    .where(and(eq(settings.userId, userId), inArray(settings.key, ['athlete_profile', HRMAX_OBSERVED_KEY])))
  const by = new Map(rows.map((r) => [r.key, r.value]))
  return { age: validAge((parse(by.get('athlete_profile')) as { age?: unknown } | null)?.age), observed: validObservation(parse(by.get(HRMAX_OBSERVED_KEY))) }
}

export const loadUserAge = async (userId: string) => (await loadHrMaxInputs(userId)).age

// The user's profile with the HFmax fallbacks applied (what a scope holds): own > max(age estimate, runs) > default.
export async function loadResolvedProfile(userId: string): Promise<ResolvedProfile> {
  const [stored, { age, observed }] = await Promise.all([loadUserProfile(userId), loadHrMaxInputs(userId)])
  return resolveProfile(stored, age, observed)
}

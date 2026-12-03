// DB side of the runner's profile (lib/profile.ts): one user_profile row per user.
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings, userProfile } from '@/lib/db/schema'
import { mine, own } from '@/lib/db/owned'
import type { HrMaxObservation } from '@/lib/analytics/hrmax-observed'
import { ZONE_MODELS, resolveProfile, type ResolvedProfile, type UserProfile, type ZoneModel } from '@/lib/profile'

type Row = typeof userProfile.$inferSelect

const fromRow = (r: Row): UserProfile => ({
  hrMax: r.hrMax, hrRest: r.hrRest, lthr: r.lthr,
  zoneModel: ZONE_MODELS.includes(r.zoneModel as ZoneModel) ? r.zoneModel as ZoneModel : null,
  pbTime: r.pbTime, pbRace: r.pbRace, pbHr: r.pbHr, vo2max: r.vo2max, weightKg: r.weightKg, easyPace: r.easyPace,
  timezone: r.timezone, locale: r.locale,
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

export async function saveUserProfile(p: UserProfile) {
  const set = { ...p, updatedAt: Math.floor(Date.now() / 1000) }
  await db.insert(userProfile).values(mine(set)).onConflictDoUpdate({ target: userProfile.userId, set })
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

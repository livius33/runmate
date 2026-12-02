// DB side of the runner's profile (lib/profile.ts): one user_profile row per user.
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings, userProfile } from '@/lib/db/schema'
import { mine, own } from '@/lib/db/owned'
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

// The age from the training profile (settings 'athlete_profile'), which feeds the HFmax estimate while the runner has
// set no HFmax. Explicit user id for the same reason as loadUserProfile; null = none or unreadable.
export async function loadUserAge(userId: string): Promise<number | null> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(and(eq(settings.userId, userId), eq(settings.key, 'athlete_profile'))).limit(1)
  if (!row) return null
  try {
    const age = (JSON.parse(row.value) as { age?: unknown } | null)?.age
    return typeof age === 'number' ? age : null
  } catch { return null }
}

// The user's profile with the age-based HFmax estimate applied (what a scope holds).
export async function loadResolvedProfile(userId: string): Promise<ResolvedProfile> {
  const [stored, age] = await Promise.all([loadUserProfile(userId), loadUserAge(userId)])
  return resolveProfile(stored, age)
}

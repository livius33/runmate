import { NextResponse } from 'next/server'
import { hrZones, raceHr } from '@/lib/analytics/hr'
import { HEALTH_PROFILE_FIELDS, resolveProfile, validateProfile } from '@/lib/profile'
import { loadOwnProfile, loadUserAge, saveUserProfile } from '@/lib/profile-store'
import { scopeUserId } from '@/lib/scope'
import { withUser } from '@/lib/server/scope'
import { consentBlocked, newHealthData } from '@/lib/legal/intake'

export const runtime = 'nodejs'

// What was stored (empty fields = defaults), what applies, and the zones and race caps that follow from it.
// Without an own HFmax the age from the training profile gives the estimate (resolved.hrMaxSource says which).
async function view(stored: Awaited<ReturnType<typeof loadOwnProfile>>) {
  const resolved = resolveProfile(stored, await loadUserAge(scopeUserId()))
  return { stored, resolved, zones: hrZones(resolved), raceHr: { marathon: raceHr(42.195, resolved), half: raceHr(21.0975, resolved), tenK: raceHr(10, resolved) } }
}

// Mein Profil (Phase 2): HFmax, Ruhepuls, LTHR, Zonenmodell, Bestzeit, Gewicht, Zeitzone, Sprache.
export const GET = withUser(async () => NextResponse.json(await view(await loadOwnProfile())))

export const PUT = withUser(async (req: Request) => {
  const parsed = validateProfile(await req.json().catch(() => null), await loadUserAge(scopeUserId()))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  // The form sends the whole profile: health values already stored pass without consent, new or changed ones need it.
  const blocked = await consentBlocked(newHealthData({ ...parsed.profile }, await loadOwnProfile() as Record<string, unknown> | null, HEALTH_PROFILE_FIELDS))
  if (blocked) return blocked
  await saveUserProfile(parsed.profile)
  return NextResponse.json(await view(parsed.profile))
})

import { NextResponse } from 'next/server'
import { capFallbacks, easyHrCap, hrZones, raceHr, thresholdHrCap } from '@/lib/analytics/hr'
import { HEALTH_PROFILE_FIELDS, resolveProfile, validateProfile } from '@/lib/profile'
import { GARMIN_MAX_HR_KEY, loadHrMaxInputs, loadOwnProfile, saveUserProfile } from '@/lib/profile-store'
import { HRMAX_STATE_KEY, loadHrMaxState } from '@/lib/analytics/hrmax-store'
import { suggestHrMax } from '@/lib/analytics/hrmax-observed'
import { getSettingJson, mergeSettingJson } from '@/lib/db/settings'
import { scopeUserId } from '@/lib/scope'
import { withUser } from '@/lib/server/scope'
import { consentBlocked, newHealthData } from '@/lib/legal/intake'
import { jsonBody } from '@/lib/server/body'

export const runtime = 'nodejs'

// What was stored (empty fields = defaults), what applies, and the zones and race caps that follow from it.
// Without an own HFmax the age from the training profile gives the estimate (resolved.hrMaxSource says which).
async function view(stored: Awaited<ReturnType<typeof loadOwnProfile>>) {
  const [{ age, observed }, state, garminMaxHr] = await Promise.all([loadHrMaxInputs(scopeUserId()), loadHrMaxState(), getSettingJson<number | null>(GARMIN_MAX_HR_KEY)])
  const resolved = resolveProfile(stored, age, observed)
  // hrMaxSuggestion: own value clearly below the runs → offer them (POST /api/profile/hrmax); hrMaxNotice: the effective
  // value changed because of new runs and the runner has not dismissed the note yet.
  return { stored, resolved, garminMaxHr: typeof garminMaxHr === 'number' ? garminMaxHr : null, hrMaxSuggestion: suggestHrMax(stored?.hrMax, observed, state.suggestionDismissed), hrMaxNotice: state.notice, zones: hrZones(resolved), caps: { easy: easyHrCap(resolved), threshold: thresholdHrCap(resolved), fallbacks: capFallbacks(resolved) }, raceHr: { marathon: raceHr(42.195, resolved), half: raceHr(21.0975, resolved), tenK: raceHr(10, resolved) } }
}

// Mein Profil (Phase 2): HFmax, Ruhepuls, LTHR, Zonenmodell, Bestzeit, Gewicht, Zeitzone, Sprache.
export const GET = withUser(async () => NextResponse.json(await view(await loadOwnProfile())))

export const PUT = withUser(async (req: Request) => {
  const { age, observed } = await loadHrMaxInputs(scopeUserId())
  const parsed = validateProfile(await jsonBody(req), age, observed)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  // The form sends the whole profile: health values already stored pass without consent, new or changed ones need it.
  const blocked = await consentBlocked(newHealthData({ ...parsed.profile }, await loadOwnProfile() as Record<string, unknown> | null, HEALTH_PROFILE_FIELDS))
  if (blocked) return blocked
  await saveUserProfile(parsed.profile)
  // The new effective value is the new baseline, without a note: the next ingest must not report "before <old own value>".
  const now = resolveProfile(parsed.profile, age, observed)
  await mergeSettingJson(HRMAX_STATE_KEY, { reported: { value: now.hrMax, source: now.hrMaxSource }, notice: null })
  return NextResponse.json({ ...await view(parsed.profile), warnings: parsed.warnings })
})

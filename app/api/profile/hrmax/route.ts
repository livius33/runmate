import { NextResponse } from 'next/server'
import { z } from 'zod'
import { hrZones, raceHr } from '@/lib/analytics/hr'
import { suggestHrMax } from '@/lib/analytics/hrmax-observed'
import { HRMAX_STATE_KEY, loadHrMaxState } from '@/lib/analytics/hrmax-store'
import { mergeSettingJson } from '@/lib/db/settings'
import { HEALTH_PROFILE_FIELDS, resolveProfile, validateProfile } from '@/lib/profile'
import { loadHrMaxInputs, loadOwnProfile, saveUserProfile } from '@/lib/profile-store'
import { consentBlocked, newHealthData } from '@/lib/legal/intake'
import { scopeUserId } from '@/lib/scope'
import { withUser } from '@/lib/server/scope'
import { jsonBody } from '@/lib/server/body'

export const runtime = 'nodejs'

// The runner's answer to the HFmax hints (components/plan/HrMaxNotice.tsx):
//  - accept: take the value the runs show as the own HFmax (only while the suggestion holds; the value is read here,
//    never taken from the request),
//  - dismiss-suggestion: keep the own value; the hint returns only when the runs show a higher value,
//  - dismiss-notice: the "HFmax raised" note was read.
const Body = z.object({ action: z.enum(['accept', 'dismiss-suggestion', 'dismiss-notice']) })

export const POST = withUser(async (req: Request) => {
  const parsed = Body.safeParse(await jsonBody(req))
  if (!parsed.success) return NextResponse.json({ error: 'Unbekannte Aktion.' }, { status: 400 })
  const [stored, { age, observed }, state] = await Promise.all([loadOwnProfile(), loadHrMaxInputs(scopeUserId()), loadHrMaxState()])
  const { action } = parsed.data
  if (action === 'dismiss-notice') {
    await mergeSettingJson(HRMAX_STATE_KEY, { notice: null })
  } else {
    const hint = suggestHrMax(stored?.hrMax, observed, state.suggestionDismissed)
    if (!hint) return NextResponse.json({ error: 'Es gibt keinen Vorschlag mehr.' }, { status: 409 })
    if (action === 'dismiss-suggestion') {
      await mergeSettingJson(HRMAX_STATE_KEY, { suggestionDismissed: hint.value })
    } else {
      const next = validateProfile({ ...stored, hrMax: hint.value }, age, observed)
      if (!next.ok) return NextResponse.json({ error: next.error }, { status: 400 })
      const blocked = await consentBlocked(newHealthData({ ...next.profile }, stored as Record<string, unknown> | null, HEALTH_PROFILE_FIELDS))
      if (blocked) return blocked
      await saveUserProfile(next.profile)
      // The new own value is the new baseline: no note, and the next ingest reports from it.
      await mergeSettingJson(HRMAX_STATE_KEY, { reported: { value: next.profile.hrMax, source: 'own' }, notice: null })
    }
  }
  const [profile, inputs, after] = [await loadOwnProfile(), await loadHrMaxInputs(scopeUserId()), await loadHrMaxState()]
  const resolved = resolveProfile(profile, inputs.age, inputs.observed)
  return NextResponse.json({
    stored: profile, resolved, hrMaxSuggestion: suggestHrMax(profile?.hrMax, inputs.observed, after.suggestionDismissed), hrMaxNotice: after.notice,
    zones: hrZones(resolved), raceHr: { marathon: raceHr(42.195, resolved), half: raceHr(21.0975, resolved), tenK: raceHr(10, resolved) },
  })
})

import { NextResponse } from 'next/server'
import { validateZoneFloors, resolveProfile } from '@/lib/profile'
import { loadHrMaxInputs, loadOwnProfile, loadZonesSource, saveOwnZones, saveZonesOptOut } from '@/lib/profile-store'
import { consentBlocked } from '@/lib/legal/intake'
import { scopeUserId } from '@/lib/scope'
import { withUser } from '@/lib/server/scope'
import { jsonBody } from '@/lib/server/body'

export const runtime = 'nodejs'

// The runner's own zone limits: body { floors: [Z2, Z3, Z4, Z5] } (lower limits, bpm). Own limits win over Garmin's.
export const PUT = withUser(async (req: Request) => {
  const body = (await jsonBody(req)) as { floors?: unknown } | null
  const [stored, { age, observed }] = await Promise.all([loadOwnProfile(), loadHrMaxInputs(scopeUserId())])
  const hrMax = resolveProfile(stored, age, observed).hrMax
  const parsed = validateZoneFloors(body?.floors, hrMax, stored?.hrRest)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const blocked = await consentBlocked()
  if (blocked) return blocked
  await saveOwnZones(parsed.floors)
  return NextResponse.json({ ok: true })
})

// Back to the computed zones. Garmin zones are declined for good (zones_source 'model': the sync leaves it alone);
// own zones are simply removed (a later Garmin sync may bring in the Garmin zones).
export const DELETE = withUser(async () => {
  if ((await loadZonesSource()) === 'garmin') await saveZonesOptOut()
  else await saveOwnZones(null)
  return NextResponse.json({ ok: true })
})

// Take the Garmin zones back after declining them: the next sync stores them again (unless they are factory zones).
export const POST = withUser(async () => {
  if ((await loadZonesSource()) === 'model') await saveOwnZones(null)
  return NextResponse.json({ ok: true })
})

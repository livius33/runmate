import { NextResponse } from 'next/server'
import { validateZoneFloors, resolveProfile } from '@/lib/profile'
import { loadHrMaxInputs, loadOwnProfile, saveOwnZones } from '@/lib/profile-store'
import { consentBlocked } from '@/lib/legal/intake'
import { scopeUserId } from '@/lib/scope'
import { withUser } from '@/lib/server/scope'

export const runtime = 'nodejs'

// The runner's own zone limits: body { floors: [Z2, Z3, Z4, Z5] } (lower limits, bpm). Own limits win over Garmin's.
export const PUT = withUser(async (req: Request) => {
  const body = (await req.json().catch(() => null)) as { floors?: unknown } | null
  const [stored, { age, observed }] = await Promise.all([loadOwnProfile(), loadHrMaxInputs(scopeUserId())])
  const hrMax = resolveProfile(stored, age, observed).hrMax
  const parsed = validateZoneFloors(body?.floors, hrMax)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const blocked = await consentBlocked()
  if (blocked) return blocked
  await saveOwnZones(parsed.floors)
  return NextResponse.json({ ok: true })
})

// Back to the computed zones (the next Garmin sync may then bring in the Garmin zones again).
export const DELETE = withUser(async () => {
  await saveOwnZones(null)
  return NextResponse.json({ ok: true })
})

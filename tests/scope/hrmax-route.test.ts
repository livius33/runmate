// The HFmax hints (POST /api/profile/hrmax) and the baseline a profile save sets: the take-over uses the value the
// server derives (never the request's), a dismissal writes only its own field, the take-over needs the Art. 9 consent,
// and saving an own value (or clearing it) becomes the reported value without a note.
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { consents, userProfile } from '@/lib/db/schema'
import { HEALTH_CONSENT_VERSION } from '@/lib/legal/consent-text'
import { useFakeDb, rowOf } from './fake-db'

vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'user-h' }) }))

const state = {
  own: 180 as number | null,
  observed: { value: 192, date: '2026-10-05', runs: 6 } as null | { value: number; date: string; runs: number },
  consent: true,
}
const fake = useFakeDb((q) => {
  if (/^select .* from "consents"/.test(q.sql)) return state.consent ? [rowOf(consents, { userId: 'user-h', kind: 'health', grantedAt: 1_800_000_000, version: HEALTH_CONSENT_VERSION, revokedAt: null })] : []
  if (/^select .* from "user_profile"/.test(q.sql)) return [rowOf(userProfile, { userId: 'user-h', hrMax: state.own, updatedAt: 0 })]
  if (/^select "key"/.test(q.sql)) return state.observed ? [['hrmax_observed', JSON.stringify(state.observed)]] : []     // loadHrMaxInputs
  return []                                                                                                              // no stored state
})
afterAll(() => fake.restore())
beforeEach(() => { fake.log.length = 0; state.own = 180; state.observed = { value: 192, date: '2026-10-05', runs: 6 }; state.consent = true; process.env.REQUIRE_HEALTH_CONSENT = '1' })
afterEach(() => { delete process.env.REQUIRE_HEALTH_CONSENT })

const hint = await import('@/app/api/profile/hrmax/route')
const profile = await import('@/app/api/profile/route')
const post = (b: unknown) => hint.POST(new Request('http://localhost/api/profile/hrmax', { method: 'POST', body: JSON.stringify(b) }))
const writes = () => fake.log.filter((q) => /^(insert|update|delete)/.test(q.sql))
const merged = (patch: string) => writes().some((q) => /into "settings"/.test(q.sql) && q.params.includes(patch))

describe('POST /api/profile/hrmax', () => {
  it('accept: übernimmt den serverseitigen Wert, nicht den aus der Anfrage; Basis ohne Hinweis', async () => {
    const res = await post({ action: 'accept', value: 150 })
    expect(res.status).toBe(200)
    const save = writes().find((q) => /"user_profile"/.test(q.sql))!
    expect(save.params).toContain(192)
    expect(save.params).not.toContain(150)
    expect(merged('{"reported":{"value":192,"source":"own"},"notice":null}')).toBe(true)
  })

  it('accept ohne Einwilligung: 403 consent-required, nichts geschrieben', async () => {
    state.consent = false
    const res = await post({ action: 'accept' })
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('consent-required')
    expect(writes()).toEqual([])
  })

  it('dismiss-suggestion: schreibt nur dieses Feld, das Profil bleibt', async () => {
    expect((await post({ action: 'dismiss-suggestion' })).status).toBe(200)
    expect(merged('{"suggestionDismissed":192}')).toBe(true)
    expect(writes().some((q) => /"user_profile"/.test(q.sql))).toBe(false)
  })

  it('dismiss-notice: schreibt nur das Feld notice', async () => {
    expect((await post({ action: 'dismiss-notice' })).status).toBe(200)
    expect(merged('{"notice":null}')).toBe(true)
  })

  it('kein Vorschlag (Beobachtung unter eigener Wert + 5): 409, nichts geschrieben', async () => {
    state.observed = { value: 184, date: '2026-10-05', runs: 6 }
    expect((await post({ action: 'accept' })).status).toBe(409)
    expect(writes()).toEqual([])
  })

  it('unbekannte Aktion: 400', async () => {
    expect((await post({ action: 'nope' })).status).toBe(400)
  })
})

describe('PUT /api/profile setzt die Basis', () => {
  const put = (b: unknown) => profile.PUT(new Request('http://localhost/api/profile', { method: 'PUT', body: JSON.stringify(b) }))

  it('eigener Wert: gemeldet = neuer Wert, kein Hinweis', async () => {
    expect((await put({ hrMax: 175 })).status).toBe(200)
    expect(merged('{"reported":{"value":175,"source":"own"},"notice":null}')).toBe(true)
  })

  it('eigenen Wert gelöscht: gemeldet = Wert aus den Läufen, kein Hinweis', async () => {
    state.own = 175
    expect((await put({ hrMax: '' })).status).toBe(200)
    expect(merged('{"reported":{"value":192,"source":"runs"},"notice":null}')).toBe(true)
  })
})

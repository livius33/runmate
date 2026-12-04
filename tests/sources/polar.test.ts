// The Polar AccessLink source: mapping (durations, sports, local/UTC start, nights), the OAuth round trip helpers,
// connect (token exchange + registration, stored encrypted), the error mapping (403 = missing Polar consents) and
// disconnect (de-registration at Polar). Synthetic data only; no network.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { decrypt, encrypt } from '@/lib/crypto'
import { polarSource, revokePolar } from '@/lib/sources/polar'
import { isoDurationS, polarSport, toNight, toSummary } from '@/lib/sources/polar/map'
import { oauthRedirectUri, settingsReturnUrl, stateCookieValue, stateMatches } from '@/lib/sources/oauth'
import { SourceError } from '@/lib/sources/types'
import { runAsUser } from '@/lib/server/scope'
import { useFakeDb, type Query } from '../scope/fake-db'
import { exercise, installFakePolar, rechargeJson, sleepJson } from './polar-fake'

const asUser = <T>(fn: () => Promise<T>) => runAsUser('user-a', fn, { profile: null })

describe('Polar: Zuordnung', () => {
  it('ISO-Dauern', () => {
    expect(isoDurationS('PT2H44M')).toBe(9840)
    expect(isoDurationS('PT1H2M3.5S')).toBe(3723.5)
    expect(isoDurationS('PT45S')).toBe(45)
    expect(isoDurationS('P1DT1H')).toBe(90000)
    expect(isoDurationS('PT')).toBeNull()
    expect(isoDurationS('1:02:03')).toBeNull()
    expect(isoDurationS(null)).toBeNull()
  })

  it('Sportarten auf runmate-Schlüssel', () => {
    expect(polarSport('RUNNING', 'ROAD_RUNNING')).toBe('running')
    expect(polarSport('RUNNING', 'TRAIL_RUNNING')).toBe('trail_running')
    expect(polarSport('RUNNING', 'TREADMILL_RUNNING')).toBe('treadmill_running')
    expect(polarSport('RUNNING', 'TRACK_AND_FIELD_RUNNING')).toBe('track_running')
    expect(polarSport('RUNNING', 'ULTRARUNNING_RUNNING')).toBe('running')
    expect(polarSport('OTHER', 'STRENGTH_TRAINING')).toBe('strength_training')
    expect(polarSport('CYCLING', 'INDOOR_CYCLING')).toBe('indoor_cycling')
    expect(polarSport('CYCLING', 'MOUNTAIN_BIKING')).toBe('cycling')
    expect(polarSport('RUNNING', 'SOMETHING_NEW')).toBe('running')     // unknown detail → the general sport
    expect(polarSport('WALKING', null)).toBe('walking')
    expect(polarSport(undefined, undefined)).toBe('other')
  })

  it('Einheit → Zusammenfassung: Ortszeit bleibt, UTC aus dem Versatz', () => {
    const a = toSummary(exercise(1, '2026-05-10T07:30:00.000', 'RUNNING', 'ROAD_RUNNING'))!
    expect(a).toMatchObject({ sourceActivityId: 'EX1001', startLocal: '2026-05-10T07:30:00', startUtc: '2026-05-10T05:30:00Z', sport: 'running', distanceM: 10000, movingS: 3300, elapsedS: 3300, avgHr: 145, maxHr: 168 })
    expect(a.avgSpeedMs).toBeCloseTo(10000 / 3300)
    expect(toSummary({ ...exercise(2, '2026-05-10T07:30:00'), start_time_utc_offset: undefined })!.startUtc).toBeNull()
    expect(toSummary({ ...exercise(3, 'gestern') })).toBeNull()
    expect(toSummary({ ...exercise(4, '2026-05-10T07:30:00'), id: undefined })).toBeNull()
  })

  it('Nacht aus Schlaf und Nightly Recharge; ohne Schlaf leer', () => {
    expect(toNight('2026-05-10', sleepJson(), rechargeJson())).toEqual({
      date: '2026-05-10', sleepS: 27000, deepS: 5400, remS: 6600, sleepScore: 82, hrvAvg: 58, hrvStatus: null, rhr: 49, rhrSource: 'night',
    })
    expect(toNight('2026-05-10', sleepJson(), null)).toMatchObject({ sleepS: 27000, hrvAvg: null, rhr: null, rhrSource: null })
    expect(toNight('2026-05-10', null, rechargeJson())).toMatchObject({ sleepS: null, hrvAvg: null, rhr: null })
  })
})

describe('OAuth-Hilfen', () => {
  const req = new Request('http://localhost:3001/api/sources/polar/authorize', { method: 'POST' })
  it('Redirect-URI: APP_HOST mit https, sonst der eigene Ursprung', () => {
    expect(oauthRedirectUri(req, 'polar', 'runmate.example')).toBe('https://runmate.example/api/sources/polar/callback')
    expect(oauthRedirectUri(req, 'polar', 'https://runmate.example/')).toBe('https://runmate.example/api/sources/polar/callback')
    expect(oauthRedirectUri(req, 'polar', '')).toBe('http://localhost:3001/api/sources/polar/callback')
  })
  it('State nur gültig für dieselbe Quelle und denselben Wert', () => {
    const c = stateCookieValue('polar', 'abc')
    expect(stateMatches(c, 'polar', 'abc')).toBe(true)
    expect(stateMatches(c, 'polar', 'abd')).toBe(false)
    expect(stateMatches(c, 'garmin-api', 'abc')).toBe(false)
    expect(stateMatches(undefined, 'polar', 'abc')).toBe(false)
    expect(stateMatches(c, 'polar', null)).toBe(false)
  })
  it('Rücksprung in die Einstellungen', () => {
    expect(settingsReturnUrl(req, 'polar', { ok: true }).toString()).toBe('http://localhost:3001/settings?quelle=polar&verbunden=1#datenquellen')
    expect(settingsReturnUrl(req, 'polar', { error: 'Nein' }).searchParams.get('fehler')).toBe('Nein')
  })
})

describe('Polar-Quelle mit Polar-Attrappe', () => {
  let polar: ReturnType<typeof installFakePolar>
  let fake: ReturnType<typeof useFakeDb>
  let stored: unknown[] | null
  const env = { ...process.env }

  beforeAll(() => { process.env.ENCRYPTION_KEY = randomBytes(32).toString('base64') })
  beforeEach(() => {
    process.env.POLAR_CLIENT_ID = 'test-client'
    process.env.POLAR_CLIENT_SECRET = 'test-secret'
    polar = installFakePolar()
    stored = [encrypt('polar-test-token'), '4242']
    fake = useFakeDb((q: Query) => {
      if (!/"polar_accounts"/.test(q.sql)) return []
      if (q.sql.startsWith('select "token_enc"')) return stored ? [stored] : []
      if (q.sql.startsWith('select')) return stored ? [[null, 1, null, null, null]] : []
      return []
    })
  })
  afterEach(() => { polar.restore(); fake.restore() })
  afterAll(() => { process.env = env })

  it('ohne Client-Zugang nicht angeboten und ohne Datenbankzugriff', async () => {
    delete process.env.POLAR_CLIENT_ID
    expect(polarSource.meta.available).toBe(false)
    expect(await asUser(() => polarSource.status())).toEqual({ connected: false, lastSyncAt: null, error: null })
    await expect(asUser(() => polarSource.listActivities!({ since: new Date(0) }))).rejects.toMatchObject({ code: 'unavailable' })
    expect(fake.log).toEqual([])
  })

  it('Autorisierungs-URL mit Client, Scope, State und Redirect-URI', () => {
    const u = new URL(polarSource.authorizeUrl!('st4te', 'https://runmate.example/api/sources/polar/callback'))
    expect(u.origin + u.pathname).toBe('https://flow.polar.com/oauth2/authorization')
    expect(Object.fromEntries(u.searchParams)).toEqual({
      response_type: 'code', client_id: 'test-client', scope: 'accesslink.read_all', state: 'st4te', redirect_uri: 'https://runmate.example/api/sources/polar/callback',
    })
  })

  it('Verbinden: Code gegen Token (Basic), Nutzer registrieren (Bearer), Token verschlüsselt speichern', async () => {
    stored = null
    const st = await asUser(() => polarSource.connect!({ code: 'c0de', redirectUri: 'https://runmate.example/api/sources/polar/callback', consent: true }))
    expect(polar.log.map((l) => [l.method, new URL(l.url).host + new URL(l.url).pathname, l.auth])).toEqual([
      ['POST', 'polarremote.com/v2/oauth2/token', 'basic'],
      ['POST', 'www.polaraccesslink.com/v3/users', 'bearer'],
    ])
    expect(new URLSearchParams(polar.log[0].body)).toEqual(new URLSearchParams({ grant_type: 'authorization_code', code: 'c0de', redirect_uri: 'https://runmate.example/api/sources/polar/callback' }))
    const member = JSON.parse(polar.log[1].body!)['member-id']
    expect(member).toMatch(/^[0-9a-f]{32}$/)
    expect(member).not.toContain('user-a')
    const insert = fake.log.find((q) => q.sql.startsWith('insert into "polar_accounts"'))!
    expect(insert.params).toContain('4242')
    expect(insert.params).not.toContain('polar-test-token')
    expect(insert.params.some((p) => typeof p === 'string' && p !== '4242' && p !== 'user-a' && (() => { try { return decrypt(p) === 'polar-test-token' } catch { return false } })())).toBe(true)
    expect(JSON.stringify(st)).not.toContain('polar-test-token')
  })

  it('Verbinden ohne Zustimmung oder mit abgelehntem Code speichert nichts', async () => {
    await expect(asUser(() => polarSource.connect!({ code: 'c0de', redirectUri: 'https://x.example/cb' }))).rejects.toMatchObject({ code: 'invalid' })
    polar.token = null
    await expect(asUser(() => polarSource.connect!({ code: 'c0de', redirectUri: 'https://x.example/cb', consent: true }))).rejects.toMatchObject({ code: 'auth' })
    expect(fake.log.some((q) => q.sql.startsWith('insert'))).toBe(false)
  })

  it('403 bei der Registrierung = Polar-Einwilligungen fehlen', async () => {
    polar.status['/v3/users'] = 403
    const e = await asUser(() => polarSource.connect!({ code: 'c0de', redirectUri: 'https://x.example/cb', consent: true })).catch((x) => x)
    expect(e).toBeInstanceOf(SourceError)
    expect(e.message).toMatch(/account\.polar\.com/)
  })

  it('Fehler beim Abruf: 401 → neu verbinden, 429 → gebremst, 503 → nicht erreichbar', async () => {
    for (const [status, code] of [[401, 'auth'], [429, 'rate-limited'], [503, 'unavailable']] as const) {
      polar.status = { '/v3/exercises': status }
      await expect(asUser(() => polarSource.listActivities!({ since: new Date(0) }))).rejects.toMatchObject({ code })
    }
  })

  it('Aktivitäten: nur importierte Sportarten, neueste zuerst, ab `since`', async () => {
    polar.exercises = [exercise(1, '2026-05-01T07:00:00'), exercise(2, '2026-05-03T07:00:00', 'WALKING'), exercise(3, '2026-05-05T07:00:00', 'CYCLING', 'ROAD_BIKING')]
    const all = await asUser(() => polarSource.listActivities!({ since: new Date('2026-04-01T00:00:00Z') }))
    expect(all.items.map((a) => a.sourceActivityId)).toEqual(['EX1003', 'EX1001'])
    const recent = await asUser(() => polarSource.listActivities!({ since: new Date('2026-05-02T00:00:00Z') }))
    expect(recent.items.map((a) => a.sourceActivityId)).toEqual(['EX1003'])
  })

  it('Nacht: ohne Schlaf eine Anfrage, mit Schlaf zwei, bei knappem Budget nur Schlaf', async () => {
    polar.sleep['2026-05-10'] = sleepJson()
    polar.recharge['2026-05-10'] = rechargeJson()
    expect(await asUser(() => polarSource.fetchNight!('2026-05-11', 8))).toMatchObject({ requests: 1, night: { sleepS: null } })
    expect(await asUser(() => polarSource.fetchNight!('2026-05-10', 8))).toMatchObject({ requests: 2, night: { sleepS: 27000, hrvAvg: 58, rhr: 49 } })
    expect(await asUser(() => polarSource.fetchNight!('2026-05-10', 1))).toMatchObject({ requests: 1, night: { sleepS: 27000, hrvAvg: null } })
  })

  it('Trennen: bei Polar abmelden, dann Zeile löschen; Abmeldefehler blockiert nicht', async () => {
    await asUser(() => polarSource.disconnect())
    expect(polar.log.map((l) => [l.method, new URL(l.url).pathname])).toEqual([['DELETE', '/v3/users/4242']])
    expect(fake.log.some((q) => q.sql.startsWith('delete from "polar_accounts"'))).toBe(true)
    polar.log.length = 0
    polar.status['/v3/users/'] = 500
    await expect(asUser(() => revokePolar())).resolves.toBeUndefined()
  })
})

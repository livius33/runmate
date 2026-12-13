// The intervals.icu source: mapping, connect (token stored encrypted, kept out of the export), details, the history
// pages, the planned workouts it writes, and disconnect. Synthetic data only; no network.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { randomBytes } from 'node:crypto'
import { addDays, format, parseISO } from 'date-fns'
import { strFromU8, unzipSync } from 'fflate'
import { exportUserData } from '@/lib/account/data'
import { decrypt, encrypt } from '@/lib/crypto'
import { todayLocal } from '@/lib/dates'
import { intervalsSource, PUSH_DAYS, revokeIntervals } from '@/lib/sources/intervals'
import { icuSport, toNight, toSummary } from '@/lib/sources/intervals/map'
import { runAsUser } from '@/lib/server/scope'
import type { PlanSession } from '@/lib/plan/types'
import { useFakeDb, type Query } from '../scope/fake-db'
import { icuActivity, icuNight, installFakeIntervals } from './intervals-fake'

const asUser = <T>(fn: () => Promise<T>) => runAsUser('user-a', fn, { profile: null })

describe('intervals.icu: Zuordnung', () => {
  it('Aktivität: Ortszeit bleibt, Schrittfrequenz zählt beide Beine', () => {
    expect(toSummary(icuActivity(1, '2026-05-10T07:30:00'))).toMatchObject({
      sourceActivityId: 'i1001', startLocal: '2026-05-10T07:30:00', startUtc: '2026-05-10T05:30:00Z', sport: 'running', distanceM: 10000, movingS: 3300, avgCadenceSpm: 172, avgHr: 145 })
    expect(toSummary({ ...icuActivity(1, '2026-05-10T07:30:00'), average_cadence: 174 })!.avgCadenceSpm).toBe(174)
    expect(toSummary({ ...icuActivity(1, '2026-05-10T07:30:00', 'Ride'), average_cadence: 86 })!.avgCadenceSpm).toBe(86)
  })
  it('Strava-Einträge und unvollständige werden nie übernommen', () => {
    expect(toSummary({ id: '123', source: 'STRAVA', start_date_local: '2026-05-10T07:30:00' })).toBeNull()
    expect(toSummary({ ...icuActivity(1, '2026-05-10T07:30:00'), source: 'STRAVA' })).toBeNull()
    expect(toSummary({ ...icuActivity(1, '2026-05-10T07:30:00'), start_date_local: 'gestern' })).toBeNull()
  })
  it('Sportarten', () => {
    expect(['Run', 'TrailRun', 'VirtualRide', 'WeightTraining', 'NordicSki', ''].map((t) => icuSport(t, false))).toEqual(['running', 'trail_running', 'indoor_cycling', 'strength_training', 'nordic_ski', 'other'])
    expect(icuSport('Run', true)).toBe('treadmill_running')
  })
  it('Nacht: HRV ist RMSSD, ein übernommener Ruhepuls zählt nicht', () => {
    expect(toNight('2026-05-10', icuNight())).toMatchObject({ sleepS: 27000, hrvAvg: 58, rhr: 49, rhrSource: 'night' })
    expect(toNight('2026-05-10', { restingHR: 46 })).toMatchObject({ rhr: 46, rhrSource: 'day' })
    expect(toNight('2026-05-10', { restingHR: 46, tempRestingHR: true })).toMatchObject({ rhr: null, rhrSource: null })
  })
})

describe('intervals.icu: Quelle', () => {
  let icu: ReturnType<typeof installFakeIntervals>
  let fake: ReturnType<typeof useFakeDb>
  let store: Map<string, string>
  const env = { ...process.env }
  const cb = 'https://runmate.example/api/sources/intervals/callback'

  beforeAll(() => { process.env.ENCRYPTION_KEY = randomBytes(32).toString('base64') })
  beforeEach(() => {
    process.env.INTERVALS_CLIENT_ID = 'test-client'
    process.env.INTERVALS_CLIENT_SECRET = 'test-secret'
    icu = installFakeIntervals()
    store = new Map([['intervals_account', JSON.stringify({ tokenEnc: encrypt('icu-test-token'), consentedAt: 1, syncedAt: null, errorCode: null, errorAt: null })]])
    // The settings table as a map.
    fake = useFakeDb((q: Query) => {
      if (!/"settings"/.test(q.sql)) return []
      const p = q.params as string[]
      if (q.sql.startsWith('insert')) { store.set(p[1], p[2]); return [] }
      if (q.sql.startsWith('update')) { store.set('intervals_account', p[0]); return [['intervals_account']] }
      if (q.sql.startsWith('delete')) { for (const k of p) store.delete(k); return [] }
      if (/^select "user_id", "key"/.test(q.sql)) return [...store].map(([k, v]) => ['user-a', k, v])
      const hit = p.find((k) => store.has(k))
      return hit ? [[store.get(hit)]] : []
    })
  })
  afterEach(() => { icu.restore(); fake.restore() })
  afterAll(() => { process.env = env })

  it('ohne App-Zugang nicht angeboten und ohne Datenbankzugriff', async () => {
    delete process.env.INTERVALS_CLIENT_ID
    expect(intervalsSource.meta.available).toBe(false)
    expect(await asUser(() => intervalsSource.status())).toEqual({ connected: false, lastSyncAt: null, error: null })
    expect(await intervalsSource.connectedUsers!()).toEqual([])
    expect(fake.log).toEqual([])
  })

  it('Verbinden: Freigaben in der URL, Token verschlüsselt gespeichert und nicht im Export', async () => {
    expect(Object.fromEntries(new URL(intervalsSource.authorizeUrl!('st4te', cb)).searchParams)).toEqual({
      client_id: 'test-client', redirect_uri: cb, scope: 'ACTIVITY:READ,WELLNESS:READ,CALENDAR:WRITE', state: 'st4te' })
    store.clear()
    const st = await asUser(() => intervalsSource.connect!({ code: 'c0de', redirectUri: cb, consent: true }))
    expect(st.connected).toBe(true)
    const raw = store.get('intervals_account')!
    expect(raw).not.toContain('icu-test-token')
    expect(decrypt(JSON.parse(raw).tokenEnc)).toBe('icu-test-token')
    store.set('theme', '"hell"')
    const files = unzipSync(await asUser(() => exportUserData()))
    const exported = strFromU8(files['runmate-export/settings.json'])
    expect(exported).toContain('theme')
    expect(exported).not.toContain('intervals_account')
    expect(exported).not.toContain('tokenEnc')
  })

  it('abgelehnter Code oder fehlende Zustimmung speichert nichts', async () => {
    store.clear()
    await expect(asUser(() => intervalsSource.connect!({ code: 'c0de', redirectUri: cb }))).rejects.toMatchObject({ code: 'invalid' })
    icu.token = null
    await expect(asUser(() => intervalsSource.connect!({ code: 'c0de', redirectUri: cb, consent: true }))).rejects.toMatchObject({ code: 'auth' })
    expect(store.size).toBe(0)
  })

  it('Fehler: 401 und 403 → neu verbinden, 429 → gebremst, 503 → nicht erreichbar', async () => {
    for (const [status, code] of [[401, 'auth'], [403, 'auth'], [429, 'rate-limited'], [503, 'unavailable']] as const) {
      icu.status = { '/activities': status }
      await expect(asUser(() => intervalsSource.listActivities!({ since: new Date(0) }))).rejects.toMatchObject({ code })
    }
  })

  it('Historie: Seiten ohne Lücken und Doppelte, Strava-Stummel zählen nur für die Seite', async () => {
    icu.activities = Array.from({ length: 7 }, (_, i) => (i === 2 ? { id: '99', source: 'STRAVA', start_date_local: '2026-05-05T07:00:00' } : icuActivity(7 - i, `2026-05-0${7 - i}T07:00:00`)))
    const seen: string[] = []
    for (let page = 0; ; page++) {
      const r = await asUser(() => intervalsSource.listActivities!({ page, pageSize: 3 }))
      seen.push(...r.items.map((a) => a.sourceActivityId))
      if (!r.hasMore) { expect(page).toBe(2); break }
    }
    expect(seen).toEqual(['i1007', 'i1006', 'i1004', 'i1003', 'i1002', 'i1001'])
  })

  it('Detail: Original, sonst die erzeugte FIT-Datei; die Kennung wird geprüft', async () => {
    const d = await asUser(() => intervalsSource.getActivityDetail!('i1001'))
    expect(d.laps.length).toBeGreaterThan(0)
    expect(icu.log.map((l) => l.path)).toEqual(['/activity/i1001/file'])
    icu.original = 'gpx'
    icu.log.length = 0
    expect((await asUser(() => intervalsSource.getActivityDetail!('i1001'))).streams?.heartrate).toBeTruthy()
    expect(icu.log.map((l) => l.path)).toEqual(['/activity/i1001/file', '/activity/i1001/fit-file'])
    await expect(asUser(() => intervalsSource.getActivityDetail!('../athlete/1'))).rejects.toMatchObject({ code: 'invalid' })
  })

  it('Plan in den Kalender: nur die nächsten Tage, nur Änderungen, weggefallene Läufe verschwinden', async () => {
    const day = (n: number) => format(addDays(parseISO(todayLocal()), n), 'yyyy-MM-dd')
    const run = (n: number, km = 10): PlanSession => ({ date: day(n), type: 'easy', km, title: 'Locker' })
    const push = (s: PlanSession[]) => asUser(() => intervalsSource.pushPlan!(s))
    expect(await push([run(-1), run(0), run(1), { date: day(2), type: 'rest', title: 'Ruhetag' }, run(PUSH_DAYS)])).toEqual({ written: 2, removed: 0 })
    expect(Object.keys(icu.events)).toEqual([`runmate-${day(0)}`, `runmate-${day(1)}`])
    const e = icu.events[`runmate-${day(0)}`]
    expect(e).toMatchObject({ category: 'WORKOUT', type: 'Run', start_date_local: `${day(0)}T00:00:00`, name: 'Locker 10 km' })
    expect(Buffer.from(String(e.file_contents_base64), 'base64').subarray(8, 12).toString()).toBe('.FIT')

    const requests = icu.log.length
    expect(await push([run(0), run(1)])).toEqual({ written: 0, removed: 0 })
    expect(icu.log.length).toBe(requests)
    expect(await push([run(0, 8)])).toEqual({ written: 1, removed: 1 })
    expect(Object.keys(icu.events)).toEqual([`runmate-${day(0)}`])
  })

  it('Trennen: eigene Einträge entfernen, abmelden, löschen; ein Fehler dort blockiert nicht', async () => {
    store.set('intervals_pushed', JSON.stringify({ [todayLocal()]: 'x' }))
    icu.status['/events'] = 500
    await asUser(() => intervalsSource.disconnect())
    expect(icu.log.map((l) => [l.method, l.path])).toEqual([['PUT', '/athlete/0/events/bulk-delete'], ['DELETE', '/disconnect-app']])
    expect(store.size).toBe(0)
    await expect(asUser(() => revokeIntervals())).resolves.toBeUndefined()
    // A sync that ends after disconnecting does not bring the account back.
    await asUser(() => intervalsSource.markSynced!(null))
    expect(store.size).toBe(0)
  })
})

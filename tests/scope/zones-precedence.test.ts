// Garmin zones vs own zones: the decision (pure), the factory-zone detection, the opt-out, and what the store writes.
import { afterEach, describe, expect, it } from 'vitest'
import { userProfile } from '@/lib/db/schema'
import { runAsUser } from '@/lib/server/scope'
import { saveGarminZones, saveOwnZones, saveUserProfile, saveZonesOptOut } from '@/lib/profile-store'
import { garminZonesDecision, isGarminFactoryZones, resolveProfile, validateZoneFloors } from '@/lib/profile'
import { parseHeartRateZones } from '@/lib/sources/garmin-login/zones'
import { rowOf, useFakeDb } from './fake-db'

const asUser = <T>(fn: () => Promise<T>) => runAsUser('u1', fn, { profile: null })
let fake: ReturnType<typeof useFakeDb>
afterEach(() => fake?.restore())
const row = (v: Record<string, unknown>) => rowOf(userProfile, { userId: 'u1', ...v })
const writes = () => fake.log.filter((q) => /^(insert|update)/i.test(q.sql))

describe('garminZonesDecision', () => {
  it.each([
    [null, false, 'save'], ['garmin', false, 'save'],
    ['own', false, 'skip'], ['model', false, 'skip'],
    [null, true, 'skip'], ['garmin', true, 'clear'], ['own', true, 'skip'], ['model', true, 'skip'],
  ] as const)('gespeichert %s, Werkszonen %s → %s', (stored, factory, want) => {
    expect(garminZonesDecision(stored, { factory })).toBe(want)
  })
})

describe('Werkszonen erkennen (50/60/70/80/90 % der maxHeartRateUsed, je ±1)', () => {
  it.each([190, 183, 201])('erkennt das Muster bei maxHr %i, auch um ±1 verschoben', (max) => {
    const f = [0.5, 0.6, 0.7, 0.8, 0.9].map((s) => Math.round(max * s))
    expect(isGarminFactoryZones(f, max)).toBe(true)
    expect(isGarminFactoryZones(f.map((n, i) => n + (i % 2 ? 1 : -1)), max)).toBe(true)
    expect(isGarminFactoryZones(f.map((n, i) => (i === 2 ? n + 2 : n)), max)).toBe(false)
  })
  it('ohne maxHr nicht erkennbar → angepasst', () => { expect(isGarminFactoryZones([95, 114, 133, 152, 171], null)).toBe(false) })
  it('der Parser markiert Werkszonen, angepasste nicht', () => {
    const p = (f: number[]) => [{ sport: 'DEFAULT', maxHeartRateUsed: 190, zone1Floor: f[0], zone2Floor: f[1], zone3Floor: f[2], zone4Floor: f[3], zone5Floor: f[4] }]
    expect(parseHeartRateZones(p([95, 114, 133, 152, 171]))?.factory).toBe(true)
    expect(parseHeartRateZones(p([100, 125, 148, 160, 175]))?.factory).toBe(false)
  })
})

describe('saveGarminZones', () => {
  const floors: [number, number, number, number] = [125, 148, 160, 175]
  const stored = (source: string | null, f = floors, at = 1000) => row({ zonesSource: source, zone2Floor: f[0], zone3Floor: f[1], zone4Floor: f[2], zone5Floor: f[3], zonesAt: at })

  it('eigene Zonen bleiben unangetastet (kein Schreiben)', async () => {
    fake = useFakeDb(() => [stored('own')])
    expect(await asUser(() => saveGarminZones(floors, false))).toBe('skip')
    expect(writes()).toEqual([])
  })
  it('Opt-out (model) wird respektiert, auch bei angepassten Zonen', async () => {
    fake = useFakeDb(() => [row({ zonesSource: 'model', zonesAt: 5 })])
    expect(await asUser(() => saveGarminZones(floors, false))).toBe('skip')
    expect(writes()).toEqual([])
  })
  it('angepasste Garmin-Zonen ohne Vorrang werden gespeichert', async () => {
    fake = useFakeDb(() => [])
    expect(await asUser(() => saveGarminZones(floors, false, 77))).toBe('save')
    expect(writes()).toHaveLength(1)
    expect(writes()[0].params).toContain('garmin')
  })
  it('gleiche Grenzen: zonesAt bleibt, nichts wird geschrieben', async () => {
    fake = useFakeDb(() => [stored('garmin')])
    expect(await asUser(() => saveGarminZones(floors, false, 99))).toBe('save')
    expect(writes()).toEqual([])
  })
  it('geänderte Grenzen: schreibt mit neuem Zeitpunkt', async () => {
    fake = useFakeDb(() => [stored('garmin', [120, 140, 155, 170])])
    await asUser(() => saveGarminZones(floors, false, 99))
    expect(writes()).toHaveLength(1)
    expect(writes()[0].params).toContain(99)
  })
  it('Werkszonen entfernen früher übernommene Garmin-Zonen', async () => {
    fake = useFakeDb(() => [stored('garmin')])
    expect(await asUser(() => saveGarminZones(floors, true, 99))).toBe('clear')
    expect(writes()).toHaveLength(1)
    expect(writes()[0].sql).toMatch(/^update/i)
    expect(writes()[0].params).not.toContain('garmin')
  })
  it('Werkszonen ohne gespeicherte Zonen: nichts', async () => {
    fake = useFakeDb(() => [])
    expect(await asUser(() => saveGarminZones(floors, true))).toBe('skip')
    expect(writes()).toEqual([])
  })
})

describe('Opt-out und Profil speichern', () => {
  it('saveZonesOptOut schreibt Quelle model ohne Grenzen', async () => {
    fake = useFakeDb()
    await asUser(() => saveZonesOptOut(42))
    expect(writes()[0].params).toContain('model')
    expect(writes()[0].params).not.toContain('garmin')
  })
  it('Zonen zurücksetzen (saveOwnZones(null)) löscht die Quelle', async () => {
    fake = useFakeDb()
    await asUser(() => saveOwnZones(null, 42))
    expect(writes()[0].params).not.toContain('model')
  })
  const base = { hrMax: 190, hrRest: null, lthr: null, zoneModel: null, pbTime: null, pbRace: null, pbHr: null, vo2max: null, weightKg: null, easyPace: null, timezone: null, locale: null }
  it('zones undefined: Zonenspalten bleiben beim Profil-Speichern unberührt', async () => {
    fake = useFakeDb()
    await asUser(() => saveUserProfile({ ...base }))
    const [ins] = writes()
    expect(ins.sql.slice(ins.sql.indexOf('on conflict'))).not.toMatch(/zone[2-5]_floor|zones_source|zones_at/)
  })
  it('zones null: Zonenspalten werden geleert', async () => {
    fake = useFakeDb()
    await asUser(() => saveUserProfile({ ...base, zones: null }))
    const [ins] = writes()
    expect(ins.sql.slice(ins.sql.indexOf('on conflict'))).toMatch(/"zones_source" = /)
  })
})

describe('Gesunkene HFmax macht eigene Zonen ungültig', () => {
  const z = { floors: [128, 142, 156, 170] as [number, number, number, number], source: 'own' as const, at: 1 }
  it('resolveProfile ignoriert sie, die gespeicherten bleiben im Profil sichtbar', () => {
    const stored = { hrMax: 170, zones: z }
    expect(resolveProfile(stored).zones).toBeNull()
    expect(stored.zones).toBeDefined()
  })
  it('Z2 muss über dem bekannten Ruhepuls liegen', () => {
    expect(validateZoneFloors([85, 120, 140, 160], 190, 90).ok).toBe(false)
    expect(validateZoneFloors([95, 120, 140, 160], 190, 90).ok).toBe(true)
    expect(validateZoneFloors([95, 120, 140, 160], 190).ok).toBe(true)
  })
  it('bekannter Ruhepuls geht in resolveProfile ein', () => {
    const zz = { ...z, floors: [95, 120, 140, 160] as [number, number, number, number] }
    expect(resolveProfile({ hrMax: 190, hrRest: 100, zones: zz }).zones).toBeNull()
    expect(resolveProfile({ hrMax: 190, zones: zz }).zones).not.toBeNull()
  })
})

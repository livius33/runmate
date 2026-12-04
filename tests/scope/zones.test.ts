// Own and Garmin zone limits: they replace the model zones, validation, precedence, the Garmin parser, and everything
// that reads hrZones() (block HR cap) follows.
import { afterEach, describe, expect, it } from 'vitest'
import { describeZones, resolveProfile, validateZoneFloors, type StoredZones } from '@/lib/profile'
import { blockHrCap, hrZones, zoneIndex, zonesFor } from '@/lib/analytics/hr'
import { currentScope, setProcessScope } from '@/lib/scope'
import { parseHeartRateZones } from '@/lib/sources/garmin-login/zones'

const own = (floors: StoredZones['floors'] = [128, 142, 156, 170]): StoredZones => ({ floors, source: 'own', at: 1_700_000_000 })
const garmin = (floors: StoredZones['floors'] = [120, 135, 150, 165]): StoredZones => ({ floors, source: 'garmin', at: 1_700_000_000 })

describe('zonesFor mit eigenen Grenzen', () => {
  it('nutzt die vier Grenzen statt der Anteile der HFmax', () => {
    const p = resolveProfile({ hrMax: 190, zones: own() })
    expect(p.zonesSourceUsed).toBe('own')
    expect(zonesFor(p).map((z) => [z.min, z.max])).toEqual([[0, 128], [128, 142], [142, 156], [156, 170], [170, 999]])
  })

  it('ohne Zonen: das bisherige Modell, Quelle hrmax', () => {
    const p = resolveProfile({ hrMax: 190 })
    expect(p.zonesSourceUsed).toBe('hrmax')
    expect(zonesFor(p).map((z) => z.min)).toEqual([0, 133, 152, 165, 175])
  })

  it('Vorrang: eigene > Garmin > Modell (eine passt nicht zur HFmax: nächste Stufe)', () => {
    expect(resolveProfile({ hrMax: 190, zones: garmin() }).zonesSourceUsed).toBe('garmin')
    expect(resolveProfile({ hrMax: 190, zones: own() }).zonesSourceUsed).toBe('own')
    // Z5 limit at or above the effective HFmax: ignored, the model applies.
    const bad = resolveProfile({ hrMax: 160, zones: own() })
    expect(bad.zones).toBeNull()
    expect(bad.zonesSourceUsed).toBe('hrmax')
  })

  it('beschreibt die Quelle auf Deutsch', () => {
    expect(describeZones(resolveProfile({ hrMax: 190, zones: own() }))).toBe('eigene Werte')
    expect(describeZones(resolveProfile({ hrMax: 190, zones: garmin() }))).toMatch(/^von Garmin übernommen \(\d\d\.\d\d\.\d{4}\)$/)
    expect(describeZones(resolveProfile({ hrMax: 190 }))).toBe('berechnet aus HFmax 190')
  })
})

describe('Validierung der Zonengrenzen', () => {
  it('akzeptiert streng aufsteigende Werte unter der HFmax', () => {
    expect(validateZoneFloors([128, '142', 156, 170], 190)).toEqual({ ok: true, floors: [128, 142, 156, 170] })
  })
  it.each([
    [[128, 142, 142, 170], 190, /aufsteigend/],
    [[150, 140, 160, 170], 190, /aufsteigend/],
    [[79, 100, 120, 140], 190, /mindestens 80/],
    [[128, 142, 156, 190], 190, /unter der HFmax/],
    [[128, 142, 156], 190, /vier/],
    [[128, 'x', 156, 170], 190, /Zahlen/],
  ])('lehnt %j ab', (floors, max, msg) => {
    const r = validateZoneFloors(floors, max)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(msg)
  })
})

describe('Folgen: blockHrCap, zoneIndex', () => {
  const prev = currentScope()
  afterEach(() => { setProcessScope(prev.userId, prev.profile, prev.live) })

  it('blockHrCap nutzt das Ende von Z4 der eigenen Zonen', () => {
    setProcessScope('u', { hrMax: 190, zones: own() })
    const race = { distanceKm: 42.195, goalPaceS: 300 }
    expect(blockHrCap(280, race)).toBe(170)            // faster than race pace: Z4 max
    expect(hrZones()[3].max).toBe(170)
    expect(zoneIndex(150)).toBe(2)
    expect(zoneIndex(170)).toBe(4)
  })
})

describe('Garmin-Parser', () => {
  const profile = (sport: string, floors: number[], extra = {}) => ({
    sport, trainingMethod: 'HR_MAX_BASED', maxHeartRateUsed: 188, restingHeartRateUsed: 52,
    zone1Floor: floors[0], zone2Floor: floors[1], zone3Floor: floors[2], zone4Floor: floors[3], zone5Floor: floors[4], ...extra,
  })

  it('bevorzugt RUNNING vor DEFAULT', () => {
    const r = parseHeartRateZones([profile('DEFAULT', [94, 113, 132, 151, 170]), profile('RUNNING', [100, 120, 138, 156, 172])])
    expect(r).toEqual({ floors: [120, 138, 156, 172], sport: 'RUNNING', maxHr: 188, factory: false })
  })
  it('nimmt DEFAULT, wenn es kein RUNNING gibt', () => {
    expect(parseHeartRateZones([profile('CYCLING', [90, 110, 130, 150, 170]), profile('DEFAULT', [94, 113, 132, 151, 170])])?.floors).toEqual([113, 132, 151, 170])
  })
  it('überspringt ein RUNNING ohne brauchbare Grenzen', () => {
    expect(parseHeartRateZones([profile('RUNNING', [100, 120, 120, 156, 172]), profile('DEFAULT', [94, 113, 132, 151, 170])])?.sport).toBe('DEFAULT')
  })
  it('kaputte Form → null', () => {
    for (const raw of [null, undefined, 'x', 42, [], {}, [null, 3], [{ sport: 'RUNNING' }], [{ sport: 'RUNNING', zone2Floor: 'a' }], { zones: [] }]) {
      expect(parseHeartRateZones(raw)).toBeNull()
    }
  })
})

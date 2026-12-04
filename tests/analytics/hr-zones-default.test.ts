// Default HR zones (research/hr-zones-default.md §7): shares 0.70/0.80/0.87/0.92, race caps independent of the zones,
// engine caps from own zones only inside their plausibility windows.
import { afterEach, describe, expect, it } from 'vitest'
import { resolveProfile } from '@/lib/profile'
import { blockHrCap, capFallbacks, easyHrCap, raceHr, thresholdHrCap, zonesFor } from '@/lib/analytics/hr'
import { splitsFor } from '@/lib/plan/race-day'
import { currentScope, setProcessScope } from '@/lib/scope'
import { METRICS_VERSION } from '@/lib/analytics/run-metrics'

const S = [0.70, 0.80, 0.87, 0.92]
type Floors = [number, number, number, number]
const prof = (hrMax: number, floors?: Floors) => resolveProfile({ hrMax, ...(floors ? { zones: { floors, source: 'own' as const, at: 1 } } : {}) })
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const zoneOf = (p: ReturnType<typeof prof>, bpm: number) => zonesFor(p).findIndex((z) => bpm >= z.min && bpm < z.max)

describe('Standardzonen %HFmax', () => {
  it('Beispielwerte: HFmax 190 und 200', () => {
    expect(zonesFor(prof(190)).map((z) => z.max)).toEqual([133, 152, 165, 175, 999])
    expect(zonesFor(prof(200)).map((z) => z.max)).toEqual([140, 160, 174, 184, 999])
  })

  it.each(range(140, 220))('HFmax %i: Grenzen monoton, lückenlos, Rundung ±0,5', (hrMax) => {
    const z = zonesFor(prof(hrMax))
    expect(z[0].min).toBe(0)
    expect(z[4].max).toBe(999)
    z.slice(0, 4).forEach((x, i) => {
      expect(x.max).toBe(z[i + 1].min)
      expect(Math.abs(x.max - S[i] * hrMax)).toBeLessThanOrEqual(0.5)
      expect(x.max).toBeGreaterThan(x.min)
    })
  })

  it.each(range(160, 210))('HFmax %i: 89 % in Z4, 94 % in Z5, 75 % in Z2', (hrMax) => {
    const p = prof(hrMax)
    expect(zoneOf(p, Math.round(0.89 * hrMax))).toBe(3)
    expect(zoneOf(p, Math.round(0.94 * hrMax))).toBe(4)
    expect(zoneOf(p, Math.round(0.75 * hrMax))).toBe(1)
  })
})

describe('Renn-HF unabhängig von den Zonen', () => {
  it.each(range(160, 210))('HFmax %i: Marathon in Z3/Z4, HM in Z4, 10 km an der Z5-Grenze (±1 bpm)', (hrMax) => {
    const p = prof(hrMax)
    const z = zonesFor(p)
    const marathon = raceHr(42.195, p).cap
    expect(marathon).toBeGreaterThan(z[1].max)
    expect(marathon).toBeLessThanOrEqual(z[3].min + 1)
    const half = raceHr(21.0975, p).cap
    expect(half).toBeGreaterThanOrEqual(z[3].min)
    expect(half).toBeLessThan(z[3].max)
    expect(raceHr(10, p).cap).toBeGreaterThanOrEqual(z[3].max - 1)
  })

  it('eigene Zonen ändern die Renn-HF nicht', () => {
    expect(raceHr(42.195, prof(190, [128, 142, 156, 170]))).toEqual(raceHr(42.195, prof(190)))
  })
})

describe('Engine-Caps mit eigenen Zonen: Plausibilitätsfenster', () => {
  const prev = currentScope()
  afterEach(() => { setProcessScope(prev.userId, prev.profile, prev.live) })

  it('Standard: Z2-Ende und Z4-Ende', () => {
    const p = prof(200)
    expect(easyHrCap(p)).toBe(160)
    expect(thresholdHrCap(p)).toBe(184)
    expect(capFallbacks(p)).toEqual({ easy: false, threshold: false })
  })

  it('f3 im Fenster gilt; f3 = 0,62·HFmax fällt auf 0,80·HFmax zurück, Anzeige bleibt wie eingegeben', () => {
    expect(easyHrCap(prof(200, [130, 150, 165, 180]))).toBe(150)
    const low = prof(200, [100, 110, 124, 180])
    expect(zonesFor(low)[1].max).toBe(110)
    expect(easyHrCap(low)).toBe(160)
    expect(capFallbacks(low).easy).toBe(true)
  })

  it('f5 = 0,99·HFmax: Schwellen-Cap fällt auf 0,92·HFmax zurück; f5 im Fenster gilt', () => {
    const bad = prof(200, [130, 150, 170, 198])
    expect(thresholdHrCap(bad)).toBe(184)
    expect(capFallbacks(bad).threshold).toBe(true)
    expect(thresholdHrCap(prof(200, [130, 150, 170, 186]))).toBe(186)
  })

  it('blockHrCap: Renntempo-Arbeit → Renn-Cap, schneller → Schwellen-Cap', () => {
    setProcessScope('u', { hrMax: 200 })
    const race = { distanceKm: 21.0975, goalPaceS: 300 }
    expect(blockHrCap(280, race)).toBe(184)
    expect(blockHrCap(301, race)).toBe(raceHr(21.0975).cap)
  })
})

describe('Renntag-Startcap HM/10 km', () => {
  const prev = currentScope()
  afterEach(() => { setProcessScope(prev.userId, prev.profile, prev.live) })
  it.each([21.0975, 10])('%f km: erster Abschnitt 0,85·HFmax, unabhängig von den Zonen', (km) => {
    for (const hrMax of [170, 190, 205]) {
      setProcessScope('u', { hrMax })
      const race = { name: 'T', shortName: 'T', code: 'T', date: '2027-01-10', distanceKm: km, goalS: 3000, goalPaceS: 250, fallbackS: 3100, fallbackPaceS: 255 }
      expect(splitsFor(race as never)[0].hrCap).toBe(Math.round(0.85 * hrMax))
    }
  })
})

describe('Metriken', () => {
  it('METRICS_VERSION erhöht (Zonensekunden hängen an den Grenzen)', () => { expect(METRICS_VERSION).toBeGreaterThanOrEqual(5) })
})

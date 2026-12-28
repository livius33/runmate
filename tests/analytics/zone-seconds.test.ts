// Time in zones follows the current zone limits (LIV-14): a run stored under one HFmax reads as if it had been computed
// under the new one.
import { afterEach, describe, expect, it } from 'vitest'
import { computeRunMetrics, hrSecondsOf, zoneSeconds, type StreamSet } from '@/lib/analytics/run-metrics'
import { parseMetrics } from '@/lib/analytics/run-view'
import { currentScope, setProcessScope } from '@/lib/scope'
import type { UserProfile } from '@/lib/profile'

const prev = currentScope()
afterEach(() => { setProcessScope(prev.userId, prev.profile, prev.live) })

const N = 3000
const at = (f: (i: number) => number | null) => Array.from({ length: N }, (_, i) => f(i))
// 50 minutes, one sample per second, HR swinging between 120 and 185 with a gap in the HR data.
const streams: StreamSet = {
  time: at((i) => i * 1000), distance: at((i) => i * 3), moving: at((i) => i),
  hr: at((i) => (i > 700 && i < 760 ? null : Math.round(152 + 33 * Math.sin(i / 200)))), altitude: at(() => 10), cadence: at(() => 170),
}
const run = { date: '2026-12-01', distanceM: (N - 1) * 3, durationS: N, averageHr: 150, averagePaceSPerKm: 333, type: 'Run', sportType: null }
const as = (p: Partial<UserProfile>) => setProcessScope('u', p)
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('Zeit in Zonen nach einer Zonenänderung', () => {
  const changes: [string, Partial<UserProfile>][] = [
    ['HFmax 175', { hrMax: 175 }], ['HFmax 205', { hrMax: 205 }],
    ['eigene Grenzen', { hrMax: 190, zones: { floors: [125, 140, 155, 172], source: 'own', at: 1 } }],
    ['Schwellen-Modell', { hrMax: 190, lthr: 168, zoneModel: 'lthr' }],
  ]
  it.each(changes)('%s: gespeicherter Lauf zeigt dieselben Sekunden wie ein neu berechneter', (_, profile) => {
    as({ hrMax: 190 })
    const stored = computeRunMetrics(streams, run)
    const row = { metricsJson: JSON.stringify(stored) }
    expect(parseMetrics(row)!.zonesS).toEqual(stored.zonesS)       // no change = the same numbers
    as(profile)
    const read = parseMetrics(row)!
    expect(read.zonesS).toEqual(computeRunMetrics(streams, run).zonesS)
    expect(read.zonesS).not.toEqual(stored.zonesS)
    expect(Math.abs(sum(read.zonesS) - sum(stored.zonesS))).toBeLessThanOrEqual(3)   // only rounding
    expect({ ...read, zonesS: 0 }).toEqual({ ...stored, zonesS: 0 })                 // nothing else moves
  })

  it('Summe = Zeit mit Puls (Lücke zählt nicht)', () => {
    as({ hrMax: 190 })
    expect(sum(computeRunMetrics(streams, run).zonesS)).toBe(N - 1 - 59)
  })

  it('Metriken vor v6 behalten ihre Zonen; aus den Streams gezählt stimmen sie mit den neuen überein', () => {
    as({ hrMax: 190 })
    const { hrS: _, ...old } = computeRunMetrics(streams, run)
    as({ hrMax: 175 })
    expect(parseMetrics({ metricsJson: JSON.stringify({ ...old, v: 5 }) })!.zonesS).toEqual(old.zonesS)
    expect(zoneSeconds(hrSecondsOf(streams))).toEqual(computeRunMetrics(streams, run).zonesS)
  })

  it('ohne Streams oder ohne Puls: fünf Nullen, kein Fehler', () => {
    as({ hrMax: 190 })
    for (const s of [null, { ...streams, hr: at(() => null) }]) {
      const m = computeRunMetrics(s, run)
      expect(m.zonesS).toEqual([0, 0, 0, 0, 0])
      expect(parseMetrics({ metricsJson: JSON.stringify(m) })!.zonesS).toEqual([0, 0, 0, 0, 0])
    }
    expect(parseMetrics({ metricsJson: 'null' })).toBeNull()
    expect(parseMetrics({ metricsJson: '{kaputt' })).toBeNull()
  })
})

// VDOT and Daniels' training paces against the reference table of methodologies/research/vdot-paces.md (section 2, 7).
import { describe, expect, it } from 'vitest'
import { listMethodologies } from '@/lib/plan/methodology/load'
import { predictTimeS, trainingPaces } from '@/lib/plan/generator/paces'
import { referencePaces } from './pace-reference'
import { racePaceAt, raceTime, thresholdBetween15kAndHm, paceAt, vdot, vdotPaces, zonesOf } from '@/lib/plan/generator/vdot'

// marathon time (s) → VDOT, E fast, E slow, M, T, I, R (s/km); `table`: inside Daniels' published range (VDOT ≥ 30).
const ROWS = [
  { name: '2:10', t: 7800, v: 78.4, e: [213, 235], m: 185, th: 177, i: 163, r: 148, table: true },
  { name: '2:30', t: 9000, v: 66.3, e: [244, 270], m: 213, th: 203, i: 186, r: 171, table: true },
  { name: '3:00', t: 10800, v: 53.5, e: [291, 320], m: 256, th: 241, i: 221, r: 206, table: true },
  { name: '3:30', t: 12600, v: 44.6, e: [337, 371], m: 299, th: 280, i: 257, r: 242, table: true },
  { name: '4:16', t: 15360, v: 35.0, e: [407, 447], m: 364, th: 340, i: 312, r: 297, table: true },
  { name: '5:00', t: 18000, v: 28.7, e: [475, 520], m: 427, th: 398, i: 365, r: 350, table: false },
  { name: '6:00', t: 21600, v: 22.7, e: [566, 618], m: 512, th: 477, i: 439, r: 424, table: false },
]

describe('VDOT-Tempi (Referenztabelle)', () => {
  for (const row of ROWS) {
    it(`Marathon ${row.name}`, () => {
      expect(vdot(42195, row.t)).toBeCloseTo(row.v, 0)
      expect(Math.abs(vdot(42195, row.t) - row.v)).toBeLessThanOrEqual(0.1)
      const z = vdotPaces(row.t, 42195)
      const tol = row.table ? 3 : 1
      expect(Math.abs(z.easyFast - row.e[0])).toBeLessThanOrEqual(tol)
      expect(Math.abs(z.easySlow - row.e[1])).toBeLessThanOrEqual(row.table ? 5 : 1)
      for (const [got, want] of [[z.marathon, row.m], [z.threshold, row.th], [z.intervals, row.i], [z.repetition, row.r]]) {
        expect(Math.abs(got - want), `${row.name} ${want}`).toBeLessThanOrEqual(tol)
      }
    })
  }

  it('Tabellen-Stichproben (VDOT → s/km, ±3)', () => {
    const near = (got: number, want: number) => expect(Math.abs(got - want)).toBeLessThanOrEqual(3)
    const at = (v: number) => zonesOf(v)
    near(at(30).easyFast, 457); near(at(30).threshold, 384); near(at(30).intervals, 355)
    const z50 = at(50)
    near(z50.easyFast, 307); near(z50.marathon, 271.5); near(z50.threshold, 255); near(z50.intervals, 232.5); near(z50.repetition, 217.5)
    near(at(70).easyFast, 234); near(at(70).threshold, 194); near(at(70).intervals, 177.5)
    const z80 = at(80)
    near(z80.easyFast, 210); near(z80.marathon, 181.4); near(z80.threshold, 174); near(z80.intervals, 160); near(z80.repetition, 145)
  })

  it('raceTime ist die Umkehrung von vdot (±1 s)', () => {
    for (const d of [5000, 10000, 21097.5, 42195]) for (const t of [d / 5.2, d / 4, d / 3]) {
      expect(Math.abs(raceTime(vdot(d, t), d) - t)).toBeLessThanOrEqual(1)
    }
  })

  it('Monotonie für jedes VDOT: R < I < T < M < E schnell < E langsam; T − M wird mit sinkendem VDOT negativer', () => {
    let last = Infinity
    for (let v = 80; v >= 20; v -= 2) {
      const z = zonesOf(v)
      expect(z.repetition).toBeLessThan(z.intervals)
      expect(z.intervals).toBeLessThan(z.threshold)
      expect(z.threshold).toBeLessThan(z.marathon)
      expect(z.marathon).toBeLessThan(z.easyFast)
      expect(z.easyFast).toBeLessThan(z.easySlow)
      expect(z.threshold).toBeLessThanOrEqual(racePaceAt(v, 21.0975) + 3)   // T not slower than HM pace (±3 s) …
      if (raceTime(v, 15000) <= 75 * 60) expect(z.threshold).toBeGreaterThanOrEqual(racePaceAt(v, 15) - 3)   // … nor faster than 15 km pace
      expect(thresholdBetween15kAndHm(v)).toBe(true)
      expect(z.threshold - z.marathon).toBeLessThan(last)
      last = z.threshold - z.marathon
    }
  })

  it('Regression: 6:00-Ziel, Daniels-Vorlage: Schwelle ≥ 30 s/km schneller, locker ≥ 50 s/km langsamer als Marathontempo', () => {
    const t = listMethodologies().valid.find((m) => m.id === 'daniels-marathon')!.params
    const p = trainingPaces({ template: t, distance: 'marathon', goalS: 21600, profile: null })
    expect(p.paces.marathon_pace - p.paces.threshold).toBeGreaterThanOrEqual(30)
    expect(p.paces.easy - p.paces.marathon_pace).toBeGreaterThanOrEqual(50)
    expect(Math.abs(p.vdot - 22.7)).toBeLessThanOrEqual(0.1)
  })

  it('VDOT-Vorlage mit Wettkampf: VDOT aus dem Rennen, nicht aus der Zielzeit', () => {
    const t = listMethodologies().valid.find((m) => m.id === 'daniels-marathon')!.params
    const p = trainingPaces({ template: t, distance: 'marathon', goalS: 4 * 3600, profile: null, recentRace: { distanceKm: 21.0975, timeS: 5400, date: '2026-10-01' } })
    expect(p.source).toBe('race')
    expect(p.vdot).toBeCloseTo(vdot(21097.5, 5400), 6)
    expect(p.paces.threshold).toBe(Math.round(paceAt(p.vdot, 0.88)))
  })
})

// The same rows through trainingPaces(): Daniels' template against the table, the other marathon templates against the
// independent reference rule (tests/plan/pace-reference.ts), for every goal time of the table (2:10, 3:00, 4:16 …).
describe('trainingPaces() gegen die Referenztabelle, alle Zielzeiten', () => {
  const ms = listMethodologies().valid.filter((x) => x.params.distances.includes('marathon'))
  for (const row of ROWS) {
    it(`Daniels-Marathon ${row.name}: Zonen aus der Tabelle`, () => {
      const t = ms.find((m) => m.id === 'daniels-marathon')!.params
      const p = trainingPaces({ template: t, distance: 'marathon', goalS: row.t, profile: null })
      const tol = row.table ? 3 : 1.5
      expect(Math.abs(p.paces.marathon_pace - row.m)).toBeLessThanOrEqual(tol)
      expect(Math.abs(p.paces.threshold - row.th)).toBeLessThanOrEqual(tol)
      expect(Math.abs(p.paces.intervals_vo2 - row.i)).toBeLessThanOrEqual(tol)
      expect(Math.abs(p.paces.strides - row.r)).toBeLessThanOrEqual(tol)
      expect(Math.abs(p.easyBandS[0] - row.e[0])).toBeLessThanOrEqual(tol)
      expect(Math.abs(p.easyBandS[1] - row.e[1])).toBeLessThanOrEqual(row.table ? 5 : 1.5)
      expect(p.paces.easy).toBeGreaterThanOrEqual(p.easyBandS[0])
      expect(p.paces.easy).toBeLessThanOrEqual(p.easyBandS[1])
    })
    it(`andere Marathon-Vorlagen ${row.name}: Referenzregel, Marathontempo = Zielzeit, Zonen geordnet`, () => {
      for (const m of ms.filter((x) => x.params.paces.source === 'goal_time')) {
        const p = trainingPaces({ template: m.params, distance: 'marathon', goalS: row.t, profile: null })
        expect(p.racePaceS).toBe(Math.round(row.t / 42.195))
        const ref = referencePaces(m.params, 'marathon', vdot(42195, row.t), p.racePaceS)
        for (const [name, want] of Object.entries(ref)) expect(Math.abs(p.paces[name] - want), `${m.id} ${name}`).toBeLessThanOrEqual(1.5)
        expect(p.paces.strides).toBeLessThan(p.paces.intervals_vo2)
        expect(p.paces.intervals_vo2).toBeLessThan(p.paces.threshold)
        expect(p.paces.threshold).toBeLessThanOrEqual(p.paces.marathon_pace)
        expect(p.paces.marathon_pace).toBeLessThan(p.paces.easy)
      }
    })
  }
})

describe('Vorhersage bleibt Riegel (+2 % Marathon), VDOT nur für die Zonen', () => {
  it('predictTimeS: 10k 40:00 → Marathon 3:07:41, HM 1:30:00 → Marathon 3:11:24', () => {
    expect(Math.abs(predictTimeS({ distanceKm: 10, timeS: 2400 }, 'marathon') - (3 * 3600 + 7 * 60 + 41))).toBeLessThanOrEqual(1)
    expect(Math.abs(predictTimeS({ distanceKm: 21.0975, timeS: 5400 }, 'marathon') - (3 * 3600 + 11 * 60 + 24))).toBeLessThanOrEqual(1)
  })
  it('Daniels-Vorlage mit Rennen: Marathontempo = Riegel-Vorhersage, Zonen aus dem VDOT des Rennens', () => {
    const t = listMethodologies().valid.find((m) => m.id === 'daniels-marathon')!.params
    const race = { distanceKm: 10, timeS: 2400, date: '2026-10-01' }
    const p = trainingPaces({ template: t, distance: 'marathon', goalS: 4 * 3600, profile: null, recentRace: race })
    expect(p.paces.marathon_pace).toBe(Math.round(predictTimeS(race, 'marathon') / 42.195))
    expect(p.paces.threshold).toBe(Math.round(paceAt(vdot(10000, 2400), 0.88)))
  })
})

describe('Andere Vorlagen: Versätze gelten für ein 3:00-Niveau', () => {
  const ms = listMethodologies().valid
  it('bei 3:00 bleiben die heutigen Werte (Renntempo + Versatz, ±1 s)', () => {
    for (const m of ms.filter((x) => x.params.paces.source === 'goal_time' && x.params.distances.includes('marathon'))) {
      const p = trainingPaces({ template: m.params, distance: 'marathon', goalS: 10800, profile: null })
      for (const [name, off] of Object.entries(m.params.paces.offsets)) {
        expect(Math.abs(p.paces[name] - (256 + off)), `${m.id} ${name}`).toBeLessThanOrEqual(1.5)
      }
    }
  })
  it('bei 6:00 liegen Schwelle und Intervalle deutlich weiter vom Marathontempo weg als bei 3:00', () => {
    for (const m of ms.filter((x) => x.params.paces.source === 'goal_time' && x.params.distances.includes('marathon'))) {
      const a = trainingPaces({ template: m.params, distance: 'marathon', goalS: 10800, profile: null })
      const b = trainingPaces({ template: m.params, distance: 'marathon', goalS: 21600, profile: null })
      expect(a.paces.marathon_pace - a.paces.intervals_vo2, m.id).toBeLessThan(b.paces.marathon_pace - b.paces.intervals_vo2)
      expect(b.paces.easy - b.paces.marathon_pace, m.id).toBeGreaterThan(a.paces.easy - a.paces.marathon_pace)
    }
  })
})

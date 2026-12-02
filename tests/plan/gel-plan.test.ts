// Gel plan by time (research/race-fueling.md): g/h per race duration, no long gaps, nothing in the last 20 minutes.
import { describe, expect, it } from 'vitest'
import { GEL_G, gelPlan, racePlan } from '@/lib/plan/race-day'
import type { RaceInfo } from '@/lib/plan/types'

const MARATHON_KM = 42.195
const HALF_KM = 21.0975
const race = (distanceKm: number, finishS: number): RaceInfo => ({
  name: 'Test', shortName: 'Test', code: 'TST', date: '2027-04-18', distanceKm, goalS: finishS,
  goalPaceS: Math.round(finishS / distanceKm), fallbackS: finishS, fallbackPaceS: Math.round(finishS / distanceKm), startTime: '9:00',
  // Even pace: one section, so the finish time is exact.
  splits: [{ from: 0, to: distanceKm, paceS: finishS / distanceKm, hrCap: null, focus: 'even' }],
})
const t = (h: number, m: number) => (h * 60 + m) * 60
const run = (km: number, finishS: number, more = false) => {
  const r = race(km, finishS)
  const { gels, gPerHour, spacingMin } = gelPlan(racePlan('A', r), more, r)
  const inRace = gels.filter((g) => g.km != null).map((g) => g.elapsedS / 60)
  const stops = [0, ...inRace]
  const maxGap = Math.max(0, ...stops.slice(1).map((x, i) => x - stops[i]))
  return { gels, gPerHour, spacingMin, inRace, maxGap, grams: inRace.length * GEL_G, finishMin: finishS / 60 }
}

describe('gelPlan by time', () => {
  it.each([[2, 10], [3, 0], [3, 30], [4, 16], [5, 0], [6, 0]])('marathon %i:%i: 55-90 g/h, more 70-90', (h, m) => {
    const std = run(MARATHON_KM, t(h, m))
    expect(std.gPerHour).toBeGreaterThanOrEqual(55)
    expect(std.gPerHour).toBeLessThanOrEqual(90)
    const more = run(MARATHON_KM, t(h, m), true)
    expect(more.gPerHour).toBeGreaterThanOrEqual(70)
    expect(more.gPerHour).toBeLessThanOrEqual(90)
  })

  it.each([[1, 30], [2, 0], [2, 30]])('half marathon %i:%i: 30-60 g/h, more <= 70', (h, m) => {
    const std = run(HALF_KM, t(h, m))
    expect(std.gPerHour).toBeGreaterThanOrEqual(30)
    expect(std.gPerHour).toBeLessThanOrEqual(60)
    expect(run(HALF_KM, t(h, m), true).gPerHour).toBeLessThanOrEqual(70)
  })

  it('half marathon 1:10 (< 75 min): at most 30 g/h; 10 km: at most one in-race gel', () => {
    expect(run(HALF_KM, t(1, 10)).gPerHour).toBeLessThanOrEqual(30)
    expect(run(10, t(0, 50)).inRace.length).toBeLessThanOrEqual(1)
    expect(run(10, t(1, 20)).inRace.length).toBeLessThanOrEqual(1)
  })

  it.each([
    [MARATHON_KM, t(2, 10)], [MARATHON_KM, t(3, 0)], [MARATHON_KM, t(3, 30)], [MARATHON_KM, t(4, 16)], [MARATHON_KM, t(5, 0)], [MARATHON_KM, t(6, 0)],
    [HALF_KM, t(1, 30)], [HALF_KM, t(2, 0)], [HALF_KM, t(2, 30)],
  ])('%s km in %i s: gap <= 40 min, nothing in the last 20 min, first after 20 min, g/h without the pre-start gel', (km, s) => {
    for (const more of [false, true]) {
      const r = run(km, s, more)
      expect(r.maxGap).toBeLessThanOrEqual(40)
      expect(Math.max(...r.inRace)).toBeLessThanOrEqual(r.finishMin - 20 + 1)
      expect(Math.min(...r.inRace)).toBeGreaterThanOrEqual(20)
      // independent of the gel objects: count x 25 g / finish hours, pre-start gel excluded
      expect(Math.abs(r.gPerHour - (r.inRace.length * 25) / (s / 3600))).toBeLessThanOrEqual(1)
      expect(r.gels.length - 1).toBe(r.inRace.length)
    }
  })

  it('the slowest marathoner is no longer starved: 6:00 gets more than 55 g/h and no 40-minute gap (was 29 g/h, 61 min)', () => {
    const r = run(MARATHON_KM, t(6, 0))
    expect(r.gPerHour).toBeGreaterThan(55)
    expect(r.maxGap).toBeLessThan(40)
  })

  it('keeps the gel before the start and a km label for display', () => {
    const { gels } = run(MARATHON_KM, t(4, 16))
    expect(gels[0]).toMatchObject({ label: 'vor dem Start', km: null, elapsedS: -900, clock: '8:45' })
    expect(gels.slice(1).every((g) => g.km != null && g.km > 0 && g.km < MARATHON_KM)).toBe(true)
  })

  it('spacing shown is the real spacing between gels (HM 1:30: about 22 min, not the nominal 35)', () => {
    const r = run(HALF_KM, t(1, 30))
    expect(r.spacingMin).toBe(Math.round((r.inRace[r.inRace.length - 1] - r.inRace[0]) / (r.inRace.length - 1)))
    expect(r.spacingMin).toBeLessThan(30)
    expect(run(10, t(0, 50)).spacingMin).toBeNull()
  })

  it('the last gel never falls into the last 20 minutes after rounding (3:00:40)', () => {
    const r = run(MARATHON_KM, t(3, 0) + 40)
    expect(Math.max(...r.inRace)).toBeLessThanOrEqual(r.finishMin - 20)
  })
})

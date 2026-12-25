// ACWR windows (logic audit 2026-10-26, finding 8): 7 and 28 calendar days including today.
import { describe, expect, it } from 'vitest'
import { addDays, format, parseISO } from 'date-fns'
import { FORM_MIN_DAYS, acwr, acwrSeries, fitnessSeries, formOf } from '@/lib/analytics/load'
import { DEFAULT_RULES, inRedZone } from '@/lib/plan/rules'

const today = '2026-10-26'
const daily = (n: number, km = 10) => Array.from({ length: n }, (_, i) => ({ date: format(addDays(parseISO(today), -i), 'yyyy-MM-dd'), distanceM: km * 1000 }))

describe('ACWR', () => {
  it('gleiche km jeden Tag: genau 1,0', () => {
    const r = acwr(daily(60), parseISO(today))
    expect(r.acuteKm).toBe(70)
    expect(r.chronicKm).toBe(70)
    expect(r.acwr).toBe(1)
  })
  it('der Lauf vor 7 Tagen zählt nicht mehr akut, der vor 28 Tagen nicht mehr chronisch', () => {
    const at = (n: number) => [{ date: format(addDays(parseISO(today), -n), 'yyyy-MM-dd'), distanceM: 10000 }]
    expect(acwr(at(6), parseISO(today)).acuteKm).toBe(10)
    expect(acwr(at(7), parseISO(today)).acuteKm).toBe(0)
    expect(acwr(at(27), parseISO(today)).chronicKm).toBe(2.5)
    expect(acwr(at(28), parseISO(today)).chronicKm).toBe(0)
  })
})

describe('ACWR-Verlauf (07-23)', () => {
  it('heute zuerst, jeder Tag wie acwr() an diesem Tag', () => {
    const runs = [...daily(40), { date: today, distanceM: 30000 }]
    const s = acwrSeries(runs, parseISO(today))
    expect(s).toHaveLength(3)
    const upTo = (i: number) => runs.filter((r) => r.date <= format(addDays(parseISO(today), -i), 'yyyy-MM-dd'))
    for (let i = 0; i < 3; i++) expect(s[i]).toBe(acwr(upTo(i), addDays(parseISO(today), -i)).acwr)
    expect(s[1]).toBe(1)                                                            // yesterday does not see today's 30 km
    expect(s[0]!).toBeGreaterThan(s[1]!)
  })
  it('ohne chronische km: null', () => {
    expect(acwrSeries([], parseISO(today), 2)).toEqual([null, null])
  })
})

// LIV-16: two runs in a new account gave "Sehr müde (ACWR 4.00)".
describe('zu kurze Vorgeschichte: kein Müdigkeitssignal', () => {
  const now = parseISO(today)
  const ago = (n: number) => format(addDays(now, -n), 'yyyy-MM-dd')
  const load = (n: number) => daily(n).map((r) => ({ ...r, durationS: 3600, averageHr: null, sufferScore: 150 }))
  it('ACWR erst, wenn der erste Lauf 28 Tage zurückliegt', () => {
    expect(acwr(daily(5), now)).toMatchObject({ acwr: 0, known: false, acuteKm: 50 })
    expect(acwrSeries(daily(5), now)).toEqual([null, null, null])
    expect(acwr(daily(27), now).known).toBe(false)
    expect(acwr(daily(28), now)).toMatchObject({ acwr: 1, known: true })
  })
  it('nach einer Pause zählt der Wiedereinstieg weiter', () => {
    expect(acwr([{ date: ago(90), distanceM: 10000 }, ...daily(5)], now)).toMatchObject({ acwr: 4, known: true })
    expect(acwr(daily(5), now, ago(400)).acwr).toBe(4)                               // the older run is outside the loaded window
  })
  it('Form (TSB) erst nach 6 Wochen', () => {
    const short = fitnessSeries(load(20), now)
    expect(short.at(-1)!.tsb).toBeLessThan(DEFAULT_RULES.tsbRed)                      // the start-up value alone would be "sehr müde"
    expect(formOf(short.at(-1))).toBeNull()
    expect(inRedZone({ tsb: formOf(short.at(-1)), acwr: null, acwrRecent: acwrSeries(daily(20), now) }, DEFAULT_RULES)).toBe(false)
    const long = fitnessSeries(load(FORM_MIN_DAYS + 1), now)
    expect(formOf(long.at(-1))).toBe(long.at(-1)!.tsb)
    expect(formOf(undefined)).toBeNull()
  })
})

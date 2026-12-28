// Every plan runmate offers must prepare its distance (low-volume.md). Reported 2026-12-28: a marathon plan from 5 km a
// week with 5 km as longest run, offered with a "Plan übernehmen" button. Numbers here are written out on purpose: the
// test must not follow the constants of the code.
import { addDays, format, parseISO } from 'date-fns'
import { describe, expect, it } from 'vitest'
import type { AthleteProfile, Weekday } from '@/lib/plan/athlete-profile'
import { baseBlocks, baseWeekKm } from '@/lib/plan/base-block'
import { generateDraft, type DraftResult } from '@/lib/plan/generator/draft'
import { measureInputs } from '@/lib/plan/generator/inputs'
import { listMethodologies, listOwnBases } from '@/lib/plan/methodology/load'
import type { Distance } from '@/lib/plan/methodology/schema'

const TODAY = '2026-12-28', START = '2027-01-04'
const ALL = [...listMethodologies().valid, ...listOwnBases().valid].map((m) => ({ ...m.meta, ...m.params }))
const DAYS: Record<number, Weekday[]> = { 3: [2, 4, 7], 4: [2, 4, 6, 7], 5: [1, 2, 4, 6, 7] }
const raceIn = (weeks: number) => format(addDays(parseISO(START), 7 * weeks - 1), 'yyyy-MM-dd')
const MIN: Record<Distance, { long: number; week: number }> = { '10k': { long: 6, week: 12 }, half: { long: 12, week: 23 }, marathon: { long: 21, week: 39 } }

function plan(kind: Distance, t: (typeof ALL)[number], weeklyKm: number, date: string, n = 3, more: Partial<AthleteProfile> = {}): DraftResult {
  const profile = { v: 1, availableDays: DAYS[n], qualityDays: [], kbDays: [], longRunDay: 7, weeklyKm, ...more } as unknown as AthleteProfile
  return generateDraft({
    goal: { id: 'g', kind, priority: 'A', name: 'Lauf', date, confirmed: true, distanceKm: null, goalS: null, loops: null }, template: t as never, start: START, profile,
    measured: measureInputs({ runs: [], plan: [], weeks: [], today: TODAY, start: START, distance: kind, profile }),
  })
}
const of = (kind: Distance) => ALL.filter((t) => t.distances.includes(kind))
const longest = (d: Extract<DraftResult, { ok: true }>) => Math.max(...d.workouts.sessions.filter((s) => s.type !== 'race').map((s) => s.km ?? 0))
const peak = (d: Extract<DraftResult, { ok: true }>) => Math.max(...d.days.weeks.map((w) => w.km))

describe('Jeder angebotene Plan bereitet seine Distanz vor', () => {
  it('der gemeldete Fall: 5 km pro Woche, Marathon in 13 Wochen → kein Plan, sondern was stattdessen geht', () => {
    for (const t of of('marathon')) {
      const d = plan('marathon', t, 5, '2027-04-04')
      expect(d.ok).toBe(false)
      if (d.ok) continue
      expect(d.error).toContain('reichen 13 Wochen nicht für einen Marathon')
      expect(d.error).toContain('ein Rennen ab dem')
      expect(d.error).toContain('10 km')
      expect(d.fixes).toEqual(expect.arrayContaining(['distance', 'race', 'base']))
    }
    expect(plan('10k', of('10k')[0], 5, '2027-04-04').ok).toBe(true)      // the way out it offers works
  })

  for (const kind of ['10k', 'half', 'marathon'] as const) it(`${kind}: ein brauchbarer Plan oder ein Grund mit Ausweg`, () => {
    for (const t of of(kind)) for (const km of [5, 10, 20, 30, 45, 70]) for (const weeks of [6, 12, 18, 30]) for (const n of [3, 4, 5]) {
      const d = plan(kind, t, km, raceIn(weeks), n), label = `${t.id} ${km} km, ${weeks} Wochen, ${n} Tage`
      if (!d.ok) { expect(d.fixes ?? (d.fix ? [d.fix] : []), `${label}: ${d.error}`).not.toEqual([]); continue }
      expect(longest(d), label).toBeGreaterThanOrEqual(MIN[kind].long)
      expect(peak(d), label).toBeGreaterThanOrEqual(MIN[kind].week)
      // Never by jumps: load weeks grow by 15 % or 3 km, and never past 2.2 km per week on average below 40 km.
      if (km < 40) expect(peak(d), label).toBeLessThanOrEqual(Math.max(km * 2, km + 2.2 * weeks))
    }
  })

  it('das vorgeschlagene Datum ergibt wirklich einen Plan', () => {
    for (const kind of ['half', 'marathon'] as const) for (const t of of(kind)) for (const km of [5, 15, 25]) {
      const d = plan(kind, t, km, raceIn(9))
      if (d.ok) continue
      const m = /ab dem (\d+)\.(\d+)\.(\d+)/.exec(d.error)
      expect(m, `${t.id} ${km} km: ${d.error}`).not.toBeNull()
      const date = `${m![3]}-${m![2].padStart(2, '0')}-${m![1].padStart(2, '0')}`
      expect(plan(kind, t, km, date).ok, `${t.id} ${km} km am ${date}`).toBe(true)
    }
  })

  it('mehr Zeit bringt mehr: 20 km pro Woche reichen mit 26 Wochen für den Marathon', () => {
    const ok = (weeks: number) => of('marathon').filter((t) => plan('marathon', t, 20, raceIn(weeks)).ok).length
    expect(ok(10)).toBe(0)
    expect(ok(26)).toBe(of('marathon').length)
  })

  it('ein zu kleines Tageslimit wird als Grund genannt, nicht die Zeit', () => {
    const d = plan('marathon', of('marathon')[0], 45, raceIn(20), 5, { maxKmWeekday: 8, maxKmWeekend: 12 })
    expect(d).toMatchObject({ ok: false, error: expect.stringContaining('Dein Tageslimit im Profil') })
  })
})

describe('Ohne Ziel mit wenig Umfang', () => {
  it('5 km pro Woche: beginnt bei 5 statt 30 km und wächst in kleinen Schritten', () => {
    const profile = { v: 1, availableDays: DAYS[3], qualityDays: [], kbDays: [], longRunDay: 7, weeklyKm: 5 } as unknown as AthleteProfile
    const first = baseBlocks({ blocks: [], runs: [], today: TODAY, profile, settings: { v: 1, paused: false, start: START } as never })[0]
    expect(first.weeks[0].km).toBeGreaterThanOrEqual(4)
    expect(first.weeks[0].km).toBeLessThanOrEqual(6)
    for (const w of first.weeks) expect(first.sessions.filter((s) => s.date >= w.start && s.date <= w.end && (s.km ?? 0) > 0).length).toBeGreaterThanOrEqual(1)
    const km = baseWeekKm({ start: START, end: raceIn(16) }, [], TODAY, null, 5).map((w) => w.km)
    km.forEach((k, i) => expect(k).toBeLessThanOrEqual(5 + 1.5 * i + 0.5))
    expect(Math.max(...km)).toBeGreaterThan(18)
  })
})

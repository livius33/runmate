// The method follows the run days (week-layout.md 1.4): every template gives a sensible week from 3 days on.
import { describe, expect, it } from 'vitest'
import { listMethodologies, listOwnBases } from '@/lib/plan/methodology/load'
import { generateDraft, type Draft } from '@/lib/plan/generator/draft'
import { compareFit, fitToRunDays, runDaysFit } from '@/lib/plan/generator/run-days'
import { buildProfiles, type ProfileInput } from '@/lib/onboarding/profile'
import { measureInputs } from '@/lib/plan/generator/inputs'
import { tuneTemplate } from '@/lib/plan/methodology/tune'
import type { Weekday } from '@/lib/plan/athlete-profile'

const ALL = [...listMethodologies().valid, ...listOwnBases().valid].map((m) => m.params)
const DAYS: Record<number, Weekday[]> = { 2: [3, 7], 3: [2, 4, 7], 4: [2, 4, 6, 7], 5: [1, 2, 4, 6, 7], 6: [1, 2, 3, 4, 6, 7], 7: [1, 2, 3, 4, 5, 6, 7] }
const profile = (n: number, weeklyKm = 45) => {
  const p = buildProfiles({ hrMax: 188, hrMaxUnknown: false, age: null, hrRest: null, race: null, weightKg: null, timezone: null, weeklyKm, longestRunKm: 18, experience: null, runDays: DAYS[n], longRunDay: 7 } satisfies ProfileInput)
  if (!p.ok) throw new Error(p.error)
  return p.athlete
}
const hansons = ALL.find((t) => t.id === 'hansons-marathon')!
const START = '2026-11-23', RACE = '2027-04-04'
const draft = (t: (typeof ALL)[number], n: number, km = 45) => {
  const p = profile(n, km)
  const kind = t.distances[0]
  return generateDraft({ goal: { id: 'g', kind, priority: 'A', name: 'Lauf', date: RACE, confirmed: true, distanceKm: null, goalS: { marathon: 13500, half: 6300, '10k': 2700 }[kind], loops: null }, template: t, start: START, profile: p,
    measured: measureInputs({ runs: [], plan: [], weeks: [], today: '2026-11-18', start: START, distance: kind, profile: p }) })
}
const loadWeeks = (d: Draft) => d.days.weeks.map((w) => ({ w, s: d.workouts.sessions.filter((x) => x.date >= w.start && x.date <= w.end && (x.km ?? 0) > 0) })).filter(({ w }) => !w.taper && !w.cutback)

describe('Vorlagen passen sich den Lauftagen an', () => {
  it('3 und 4 Lauftage: ein lockerer Lauf bleibt kürzer als der längste, höchstens Lauftage − 2 harte Einheiten', () => {
    for (const t of ALL) for (const n of [3, 4]) for (const km of [30, 60]) {
      const d = draft(t, n, km)
      expect(d.ok, `${t.id} ${n} Tage: ${d.ok ? '' : d.error}`).toBe(true)
      if (!d.ok) continue
      expect(d.fitNote).toContain(`${n} Lauftage`)
      let longest = d.inputs.longest30Km.value ?? 0
      for (const { w, s } of loadWeeks(d)) {
        longest = Math.max(longest, s.find((x) => x.type === 'long')?.km ?? 0)
        const label = `${t.id} ${n} Tage KW ${w.kw}`
        expect(s.length, label).toBeLessThanOrEqual(n)
        expect(s.filter((x) => x.key && x.type !== 'long').length, label).toBeLessThanOrEqual(n - 2)
        for (const x of s) if (x.type === 'easy' || x.type === 'recovery') expect(x.km!, label).toBeLessThanOrEqual(Math.max(5, longest * 0.9))
      }
    }
  })
  it('genug Lauftage: die Vorlage bleibt, wie sie ist', () => {
    for (const t of ALL) {
      expect(fitToRunDays(t, profile(7), 360, t.distances[0])).toBe(t)
      expect(runDaysFit(t, profile(7))).toMatchObject({ loss: 0, text: null })
    }
  })
  it('Hansons mit 3 Tagen: der Longrun darf über 26 km, ein eigener Wert gilt weiter', () => {
    expect(fitToRunDays(hansons, profile(3), 360, 'marathon').week.long_run).toMatchObject({ max_km: 30, share: 0.4 })
    expect(fitToRunDays(hansons, profile(4), 360, 'marathon').week.long_run.max_km).toBe(26)
    const own = tuneTemplate(hansons, { 'week.long_run.max_km': 24 })
    expect(own.ok && fitToRunDays(own.template, profile(3), 360, 'half').week.long_run.max_km).toBe(24)
  })
  it('zwei Lauftage: 10 km ja, Halbmarathon und Marathon mit Grund und Ausweg', () => {
    for (const t of ALL) {
      const d = draft(t, 2)
      if (t.distances[0] === '10k') expect(d.ok).toBe(true)
      else expect(d).toMatchObject({ ok: false, fix: 'runDays', error: expect.stringContaining('mindestens 3 Lauftage') })
    }
  })
  it('Reihenfolge: bei 3 Tagen nicht Hansons zuerst', () => {
    const fit = (t: (typeof ALL)[number]) => ({ ...runDaysFit(t, profile(3)), longMinutes: t.week.long_run.max_minutes })
    const order = ALL.filter((t) => t.distances[0] === 'marathon').sort((a, b) => compareFit(fit(a), fit(b))).map((t) => t.id)
    expect(order[0]).toBe('runmate-own-marathon')
    expect(order.indexOf('hansons-marathon')).toBeGreaterThan(1)
  })
})

describe('Langsame Läufer', () => {
  it('die Woche wächst mit dem Longrun, den dieser Läufer laufen darf, nicht mit der Minutengrenze des Buchs', () => {
    const t = listMethodologies().valid.find((m) => m.meta.id === 'norwegian-threshold-half')!
    const fitted = fitToRunDays({ ...t.meta, ...t.params } as never, profile(4), 800, 'half')
    expect(fitted.volume.peak.max_km).toBeGreaterThanOrEqual(35)   // 110 min at 13:20/km gave 25 km (simulation, 2026-12-29)
  })
})

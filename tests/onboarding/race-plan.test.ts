// No dead end in the onboarding's goal step: whatever the runner enters, there is a plan, or a reason with a way out.
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { addDays, format, parseISO } from 'date-fns'
import { apply, currentStep, newState, stepsFor, type OnboardingState } from '@/lib/onboarding/flow'
import { buildProfiles, type ProfileInput } from '@/lib/onboarding/profile'
import { RACE_KINDS, methodFor, methodsFor, raceProblem, type MethodOption, type RaceKind } from '@/lib/onboarding/race-plan'
import { listMethodologies, listOwnBases } from '@/lib/plan/methodology/load'
import { generateDraft } from '@/lib/plan/generator/draft'
import { runDaysFit } from '@/lib/plan/generator/run-days'
import { measureInputs } from '@/lib/plan/generator/inputs'
import type { AthleteProfile, Weekday } from '@/lib/plan/athlete-profile'

const TODAY = '2026-11-18', START = '2026-11-23'
const option = (own: boolean, profile: AthleteProfile | null = null) => (m: ReturnType<typeof listMethodologies>['valid'][number]): MethodOption =>
  ({ id: m.id, name: m.meta.name, summary: m.meta.summary, distances: m.meta.distances, taperWeeks: m.params.phases.taper.weeks, fit: { ...runDaysFit(m.params, profile), longMinutes: m.params.week.long_run.max_minutes }, ...(own ? { own: {} } : {}) })
const all = (p: AthleteProfile | null) => [...listMethodologies().valid.map(option(false, p)), ...listOwnBases().valid.map(option(true, p))]
const ALL = all(null)
const params = (id: string) => [...listMethodologies().valid, ...listOwnBases().valid].find((m) => m.id === id)!.params
const PROFILE: ProfileInput = {
  hrMax: 188, hrMaxUnknown: false, age: null, hrRest: null, race: null, weightKg: null, timezone: null,
  weeklyKm: 40, longestRunKm: null, experience: null, runDays: [1, 3, 5, 7], longRunDay: 7,
}
const plus = (d: string, n: number) => format(addDays(parseISO(d), n), 'yyyy-MM-dd')

describe('Ziel-Schritt ohne Sackgasse', () => {
  it('jede Distanz hat eine Methode, und nur passende werden angeboten', () => {
    for (const [kind] of RACE_KINDS) {
      const m = methodsFor(ALL, kind, START, '2027-06-06', true)
      expect(m.length, kind).toBeGreaterThan(0)
      for (const x of m) expect(params(x.id).distances).toContain(kind)
    }
    expect(methodsFor(ALL, 'half', START, '', true).some((m) => m.id.startsWith('runmate-own'))).toBe(false)
  })

  it('Distanz geändert: die alten Methoden sind weg (früher: „Vorlage passt nicht zu …“ ohne Ausweg)', () => {
    const half = methodsFor(ALL, 'half', START, '2027-04-04', true).map((m) => m.id)
    const marathon = methodsFor(ALL, 'marathon', START, '2027-04-04', true).map((m) => m.id)
    expect(half.filter((id) => marathon.includes(id))).toEqual([])
  })

  it('keine Methode oder zu kurz: Grund, frühester Termin und ein Ausweg', () => {
    expect(raceProblem({ start: START, days: 4, tenK: false, kind: '10k', date: '2027-04-04', methods: methodsFor(ALL, '10k', START, '2027-04-04', false) })).toMatchObject({ fixes: ['race', 'base'], text: expect.stringContaining('noch keine Trainingsmethode') })
    const soon = methodsFor(ALL, 'marathon', START, '2026-12-06', true)
    const p = raceProblem({ start: START, days: 4, tenK: true, kind: 'marathon', date: '2026-12-06', methods: soon })
    expect(p).toBeNull()                              // the generator answers, with a date that works for this runner
    expect(soon.some((m) => m.fits)).toBe(false)
    expect(methodFor(soon, '')).toBe(soon[0])
    expect(raceProblem({ start: START, days: 4, tenK: true, kind: 'marathon', date: '2026-11-01', methods: soon })).toMatchObject({ fixes: ['race', 'base'], text: expect.stringContaining('vor dem ersten Trainingstag') })
    const from = soon.map((m) => m.from).sort()[0]
    expect(raceProblem({ start: START, days: 4, tenK: true, kind: 'marathon', date: from, methods: methodsFor(ALL, 'marathon', START, from, true) })).toBeNull()
  })

  it('zwei Lauftage: 10 km geht, Halbmarathon und Marathon nennen Grund und Auswege', () => {
    const p = buildProfiles({ ...PROFILE, runDays: [3, 7] })
    const methods = (k: RaceKind) => methodsFor(all(p.ok ? p.athlete : null), k, START, '2027-04-04', true)
    for (const kind of ['half', 'marathon'] as const) {
      expect(raceProblem({ start: START, kind, date: '2027-04-04', methods: methods(kind), days: 2, tenK: true })).toMatchObject({ fixes: ['runDays', 'distance', 'base'], text: expect.stringContaining('mindestens 3 Lauftage') })
      expect(raceProblem({ start: START, kind, date: '2027-04-04', methods: methods(kind), days: 3, tenK: true })).toBeNull()
    }
    expect(raceProblem({ start: START, kind: '10k', date: '2027-04-04', methods: methods('10k'), days: 2, tenK: true })).toBeNull()
  })

  it('beliebige Eingaben: ein Plan – oder ein Grund mit Lösung', () => {
    const days = fc.uniqueArray(fc.constantFrom<Weekday>(1, 2, 3, 4, 5, 6, 7), { minLength: 1, maxLength: 7 })
    fc.assert(fc.property(fc.constantFrom<RaceKind>('half', 'marathon', '10k'), fc.integer({ min: 1, max: 330 }), days, fc.constantFrom<Weekday>(1, 2, 3, 4, 5, 6, 7),
      fc.option(fc.integer({ min: 0, max: 160 })), fc.option(fc.integer({ min: 600, max: 21600 })), fc.nat(), (kind, inDays, runDays, longRunDay, weeklyKm, goalS, pick) => {
        const date = plus(TODAY, inDays)
        const built = buildProfiles({ ...PROFILE, runDays, longRunDay, weeklyKm })
        if (!built.ok) { expect(built.error).toMatch(/Bitte|bitte/); return }
        const methods = methodsFor(all(built.athlete), kind, START, date, true)
        const problem = raceProblem({ start: START, kind, date, methods, days: runDays.length, tenK: true })
        if (problem) { expect(problem.fixes).toContain('base'); expect(problem.text.length).toBeGreaterThan(40); return }
        const fits = methods.filter((m) => m.fits)
        const template = params((fits.length ? fits[pick % fits.length] : methodFor(methods, '')!).id)
        const measured = measureInputs({ runs: [], plan: [], weeks: [], today: TODAY, start: START, distance: kind, profile: built.athlete })
        const d = generateDraft({ goal: { id: 'g', kind, priority: 'A', name: 'Lauf', date, confirmed: true, distanceKm: null, goalS, loops: null }, template, start: START, profile: built.athlete, measured })
        if (!d.ok && d.fixes) { expect(d.fixes).toContain('base'); expect(d.error.length).toBeGreaterThan(40) }   // too little for the distance
        else if (!d.ok) { expect(d.fix, d.error).toBe('weeklyKm'); expect(weeklyKm ?? 0).toBe(0) }
      }), { numRuns: 80 })
  })
})

describe('Zurück ohne Datenverlust', () => {
  it('ein früherer Schritt lässt sich direkt öffnen, ein späterer nicht', () => {
    const steps = stepsFor({ consentRequired: true })
    const s: OnboardingState = { ...newState('x'), done: ['consent', 'profile'], skipped: ['source'] }
    const r = apply(s, { type: 'back', to: 'profile' }, steps, 'x')
    expect(r.ok && currentStep(r.state, steps)).toBe('profile')
    expect(r.ok && apply(r.state, { type: 'back', to: 'goal' }, steps, 'x').ok).toBe(false)
  })
  it('Rennzeit: unverändert bleibt gespeichert, „keins“ löscht sie', () => {
    const first = buildProfiles({ ...PROFILE, race: { distance: 'half', time: '1:55:00' } })
    const stored = first.ok ? first.athlete : null
    expect(stored?.thresholdPaceS).toBeGreaterThan(0)
    const again = buildProfiles({ ...PROFILE, race: undefined }, stored)
    expect(again.ok && again.athlete.thresholdPaceS).toBe(stored!.thresholdPaceS)
    const none = buildProfiles({ ...PROFILE, race: null }, stored)
    expect(none.ok && none.athlete.thresholdPaceS).toBeNull()
  })
  it('ein Lauftag: gleich im Profil gesagt, nicht erst beim Plan', () => {
    expect(buildProfiles({ ...PROFILE, runDays: [7] })).toMatchObject({ ok: false, error: expect.stringContaining('zwei Lauftage') })
  })
})
